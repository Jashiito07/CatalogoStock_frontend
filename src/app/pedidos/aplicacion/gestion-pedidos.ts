import { Conectividad } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { Dinero } from '../../compartido/dominio/dinero';
import { EntregaElegida } from '../dominio/entrega';
import { Destinatario, desdeServidor, esCancelable, esModificable, limpiarNota, nuevoPedido, PedidoApp } from '../dominio/pedido';
import { ApiPedidos, CarritoParaPedidos, PedidoEnCola, RepositorioPedidosLocales } from './puertos/pedidos.puertos';

export interface ResultadoSincronizacion {
  readonly enviados: number;
  readonly rechazados: number;
  /** Quedan pedidos en la cola (sin conexión o el servidor no respondió). */
  readonly pendientes: number;
}

/** No se puede cancelar: ya está Entregado o Cancelado, o hace falta conexión. */
export class ErrorCancelacion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCancelacion';
  }
}

/** D-147: no se pudo quitar la línea (sin conexión, estado que ya no se modifica o última línea). */
export class ErrorModificacion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorModificacion';
  }
}

/** APP-02: ningún producto del pedido rechazado se puede volver a pedir. */
export class ErrorDevolucionAlCarrito extends Error {
  constructor() {
    super('Los productos de este pedido ya no están disponibles.');
    this.name = 'ErrorDevolucionAlCarrito';
  }
}

/** 5xx, 408 y 429: el servidor no pudo atender ahora; se reintenta más tarde. */
function esReintentable(error: unknown): boolean {
  return (
    error instanceof ErrorSinConexion ||
    !(error instanceof ErrorApi) ||
    error.estado >= 500 ||
    error.estado === 408 ||
    error.estado === 429 ||
    error.estado === 401
  );
}

/**
 * Pedidos del Cliente en la app (F6; contrato pedidos.md). Crear funciona sin conexión: el pedido
 * queda en «Pendiente de sincronización» (RN-06, CA-16) y se envía solo al volver la conexión
 * (CA-17). Reenviarlo no lo duplica: lleva el mismo UUID (RNF-07). El servidor decide precio, stock
 * y estado (RN-07): al recibirlo, su copia oficial reemplaza a la local (CA-18).
 */
export class GestionPedidos {
  private sincronizando: Promise<ResultadoSincronizacion> | null = null;
  private repetir = false;

  constructor(
    private readonly repositorio: RepositorioPedidosLocales,
    private readonly api: ApiPedidos,
    private readonly carrito: CarritoParaPedidos,
    private readonly conectividad: Conectividad,
    private readonly generarId: () => string,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  listar(usuarioId: string): Promise<PedidoApp[]> {
    return this.repositorio.listar(usuarioId);
  }

  buscar(usuarioId: string, clave: string): Promise<PedidoApp | null> {
    return this.repositorio.buscar(usuarioId, clave);
  }

  /** RF-PED-01: crea el pedido con lo disponible del carrito y lo quita del carrito. */
  async crearDesdeCarrito(
    usuarioId: string,
    notaTexto: string,
    usarPremio = false,
    destinatario: Destinatario | null = null,
    entrega: { readonly elegida: EntregaElegida; readonly costo: Dinero } | null = null,
  ): Promise<PedidoApp> {
    const lineas = await this.carrito.lineasParaPedir(usuarioId);
    const { pedido, solicitud } = nuevoPedido(
      this.generarId(),
      lineas,
      limpiarNota(notaTexto),
      this.reloj(),
      usarPremio,
      destinatario,
      entrega,
    );
    // APP-05: si la app se cierra aquí, o quedan las dos cosas hechas o ninguna.
    await this.repositorio.guardarNuevo(
      usuarioId,
      pedido,
      solicitud,
      this.carrito.sentenciasQuitar(usuarioId, lineas),
    );
    return pedido;
  }

  /**
   * RF-SIN-04: envía la cola en orden y trae el estado oficial de los pedidos (CA-17, CA-18). Sin
   * conexión no hace nada. Si ya hay una en curso, no se envía nada dos veces a la vez: se repite
   * una vez más al terminar (por ejemplo, volvió la conexión mientras se revisaba sin ella).
   */
  sincronizar(usuarioId: string): Promise<ResultadoSincronizacion> {
    if (this.sincronizando !== null) {
      this.repetir = true;
      return this.sincronizando;
    }
    this.sincronizando = (async () => {
      let resultado: ResultadoSincronizacion;
      do {
        this.repetir = false;
        resultado = await this.enviarYActualizar(usuarioId);
      } while (this.repetir);
      return resultado;
    })().finally(() => {
      this.sincronizando = null;
    });
    return this.sincronizando;
  }

  /**
   * APP-02: un pedido que el servidor rechazó vuelve al carrito y desaparece de la lista. Devuelve
   * los nombres de lo que ya no está disponible. Si nada puede volver, el pedido se conserva.
   */
  async devolverAlCarrito(usuarioId: string, clave: string): Promise<readonly string[]> {
    const pedido = await this.repositorio.buscar(usuarioId, clave);
    const solicitud = await this.repositorio.solicitud(usuarioId, clave);
    if (pedido === null || solicitud === null || pedido.envio !== 'RECHAZADO') {
      throw new ErrorDevolucionAlCarrito();
    }
    const devueltas = await this.carrito.devolver(usuarioId, solicitud.lineas);
    if (!devueltas.includes(true)) throw new ErrorDevolucionAlCarrito();
    await this.repositorio.borrar(usuarioId, clave);
    // Las líneas del pedido y las de su solicitud van en el mismo orden (`nuevoPedido`).
    return pedido.lineas.filter((_, i) => devueltas[i] === false).map((l) => l.nombre);
  }

  /**
   * D-115: un pedido que nunca se intentó enviar se cancela en el celular y no se manda; uno ya
   * recibido se cancela en el servidor (requiere conexión) y devuelve su reserva (CA-22).
   * APP-01: si se intentó enviar y no hubo respuesta, pudo haber llegado: la cancelación queda en la
   * cola (sobrevive al cierre) y se envía al servidor, ahora o al volver la conexión.
   */
  async cancelar(usuarioId: string, clave: string, motivoTexto: string): Promise<PedidoApp | null> {
    while (this.sincronizando !== null) await this.sincronizando.catch(() => undefined);
    const pedido = await this.repositorio.buscar(usuarioId, clave);
    if (pedido === null) return null;
    if (pedido.envio === 'PENDIENTE' && pedido.errorEnvio !== null) {
      await this.repositorio.marcarPorCancelar(usuarioId, clave);
      await this.sincronizar(usuarioId).catch(() => undefined);
      const resultado = await this.repositorio.buscar(usuarioId, clave);
      if (resultado?.envio === 'ENVIADO' && resultado.estado !== 'CANCELADO') {
        throw new ErrorCancelacion('Tu vendedor ya recibió este pedido y no se puede cancelar.');
      }
      return resultado;
    }
    if (pedido.envio !== 'ENVIADO' || pedido.idServidor === null) {
      await this.repositorio.borrar(usuarioId, clave);
      return null;
    }
    if (!esCancelable(pedido.estado)) {
      throw new ErrorCancelacion('Este pedido ya no se puede cancelar.');
    }
    if (!(await this.conectividad.estaConectado())) {
      throw new ErrorCancelacion('Necesitas conexión para cancelar un pedido que ya recibió tu vendedor.');
    }
    const servidor = await this.api.cancelar(pedido.idServidor, this.generarId(), limpiarNota(motivoTexto));
    const actualizado = desdeServidor(servidor, pedido.clave);
    await this.repositorio.guardarDelServidor(usuarioId, actualizado);
    return actualizado;
  }

  /**
   * D-147 / D-116: el Cliente quita del pedido una línea sin stock; el servidor recalcula el total
   * y devuelve la reserva. Requiere conexión.
   */
  async quitarLinea(usuarioId: string, clave: string, idLinea: string): Promise<PedidoApp> {
    await this.sincronizando?.catch(() => undefined);
    const pedido = await this.repositorio.buscar(usuarioId, clave);
    if (pedido === null || pedido.idServidor === null || !pedido.lineas.some((l) => l.id === idLinea)) {
      throw new ErrorModificacion('No encontramos ese producto en tu pedido. Actualiza e inténtalo de nuevo.');
    }
    if (!esModificable(pedido.estado)) {
      throw new ErrorModificacion('Este pedido ya no se puede cambiar.');
    }
    if (pedido.lineas.length === 1) {
      throw new ErrorModificacion('Es el único producto del pedido: si no lo quieres, cancela el pedido.');
    }
    if (!(await this.conectividad.estaConectado())) {
      throw new ErrorModificacion('Necesitas conexión para quitar un producto del pedido.');
    }
    const servidor = await this.api.modificar(pedido.idServidor, this.generarId(), [{ id: idLinea, cantidad: 0 }]);
    const actualizado = desdeServidor(servidor, pedido.clave);
    await this.repositorio.guardarDelServidor(usuarioId, actualizado);
    return actualizado;
  }

  private async enviarYActualizar(usuarioId: string): Promise<ResultadoSincronizacion> {
    let enviados = 0;
    let rechazados = 0;
    const cola = await this.repositorio.pendientes(usuarioId);
    if (!(await this.conectividad.estaConectado())) {
      return { enviados, rechazados, pendientes: cola.length };
    }
    let pendientes = 0;
    for (const [indice, enCola] of cola.entries()) {
      try {
        // APP-01: se anota antes de enviar; si la app se cierra sin respuesta, se sabe que pudo llegar.
        await this.repositorio.registrarError(usuarioId, enCola.clave, 'Envío sin confirmar.');
        await this.enviar(usuarioId, enCola);
        enviados++;
      } catch (error) {
        if (esReintentable(error)) {
          await this.repositorio.registrarError(usuarioId, enCola.clave, mensajeDe(error));
          // Sin red o servidor caído: los demás tampoco saldrían ahora; se reintenta luego, en orden.
          pendientes = cola.length - indice;
          break;
        }
        if (enCola.cancelar) {
          // El servidor no lo tiene ni lo acepta: no hay nada que cancelar.
          await this.repositorio.borrar(usuarioId, enCola.clave);
          continue;
        }
        await this.repositorio.marcarRechazado(usuarioId, enCola.clave, mensajeDe(error));
        rechazados++;
      }
    }
    if (pendientes === 0) {
      try {
        for (const servidor of await this.api.listar()) {
          await this.repositorio.guardarDelServidor(usuarioId, desdeServidor(servidor, servidor.id));
        }
      } catch {
        // El estado oficial se trae en la próxima sincronización.
      }
    }
    return { enviados, rechazados, pendientes };
  }

  /**
   * Envía un pedido de la cola. Reenviarlo devuelve el que el servidor ya tenía (RNF-07), así que
   * también sirve para saber cuál cancelar (APP-01). Sale de la cola solo al terminar las dos cosas.
   */
  private async enviar(usuarioId: string, enCola: PedidoEnCola): Promise<void> {
    let oficial = desdeServidor(await this.api.crear(enCola.solicitud), enCola.clave);
    if (enCola.cancelar && oficial.idServidor !== null && esCancelable(oficial.estado)) {
      try {
        const cancelado = await this.api.cancelar(oficial.idServidor, this.generarId(), null);
        oficial = desdeServidor(cancelado, enCola.clave);
      } catch (error) {
        // Si el servidor no permite cancelarlo, queda su estado oficial.
        if (esReintentable(error)) throw error;
      }
    }
    await this.repositorio.marcarEnviado(usuarioId, enCola.clave, oficial);
  }
}

function mensajeDe(error: unknown): string {
  if (error instanceof ErrorSinConexion) return 'Sin conexión con el servidor.';
  return error instanceof Error && error.message !== '' ? error.message : 'Error desconocido.';
}
