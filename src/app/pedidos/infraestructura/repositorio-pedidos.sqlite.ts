import { BaseDatosLocal, SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { PedidoEnCola, RepositorioPedidosLocales } from '../aplicacion/puertos/pedidos.puertos';
import { EstadoEnvio, PedidoApp, SolicitudPedido } from '../dominio/pedido';

interface FilaPedido {
  readonly clave: string;
  readonly envio: string;
  readonly error_envio: string | null;
  readonly solicitud: string | null;
  readonly datos: string;
}

/** `PedidoApp` como JSON (el dinero como texto decimal, sin flotantes). */
export function aJson(pedido: PedidoApp): string {
  const dinero = (d: Dinero | null) => (d === null ? null : d.aTexto());
  return JSON.stringify({
    ...pedido,
    subtotalInmediata: dinero(pedido.subtotalInmediata),
    subtotalEncargo: dinero(pedido.subtotalEncargo),
    descuentoFidelidad: dinero(pedido.descuentoFidelidad),
    descuentoPromociones: dinero(pedido.descuentoPromociones),
    total: dinero(pedido.total),
    lineas: pedido.lineas.map((l) => ({
      ...l,
      precioUnitario: dinero(l.precioUnitario),
      total: dinero(l.total),
      precioAnterior: dinero(l.precioAnterior),
    })),
  });
}

export function desdeJson(texto: string, envio: string, errorEnvio: string | null): PedidoApp {
  const crudo = JSON.parse(texto) as Record<string, unknown> & { lineas: Record<string, unknown>[] };
  const dinero = (v: unknown) => (typeof v === 'string' ? Dinero.desdeTexto(v) : null);
  return {
    ...(crudo as unknown as PedidoApp),
    subtotalInmediata: dinero(crudo['subtotalInmediata']) ?? Dinero.cero(),
    subtotalEncargo: dinero(crudo['subtotalEncargo']) ?? Dinero.cero(),
    // FID: un pedido guardado antes del programa no tiene estos datos.
    premioFidelidad: crudo['premioFidelidad'] === true,
    descuentoFidelidad: dinero(crudo['descuentoFidelidad']) ?? Dinero.cero(),
    // D-137: un pedido guardado antes de la promoción no la tiene.
    descuentoPromociones: dinero(crudo['descuentoPromociones']) ?? Dinero.cero(),
    total: dinero(crudo['total']) ?? Dinero.cero(),
    envio: envio as EstadoEnvio,
    errorEnvio,
    lineas: crudo.lineas.map((l) => ({
      ...(l as unknown as PedidoApp['lineas'][number]),
      // D-147: un pedido guardado antes no tiene el id de la línea (se completa al sincronizar).
      id: typeof l['id'] === 'string' ? l['id'] : null,
      precioUnitario: dinero(l['precioUnitario']),
      total: dinero(l['total']) ?? Dinero.cero(),
      precioAnterior: dinero(l['precioAnterior']),
    })),
  };
}

const COLUMNAS = 'clave, envio, error_envio, solicitud, datos';

/** Pedidos y cola de envío en SQLite (migración 007; D-89: cada cuenta los suyos). */
export class RepositorioPedidosSqlite implements RepositorioPedidosLocales {
  constructor(
    private readonly baseDatos: BaseDatosLocal,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  private ahora(): string {
    return this.reloj().toISOString();
  }

  async listar(usuarioId: string): Promise<PedidoApp[]> {
    const filas = await this.baseDatos.consultar<FilaPedido>(
      `SELECT ${COLUMNAS} FROM pedidos_locales WHERE usuario_id = ? ORDER BY creado_en DESC, clave`,
      [usuarioId],
    );
    return filas.map((f) => desdeJson(f.datos, f.envio, f.error_envio));
  }

  async buscar(usuarioId: string, clave: string): Promise<PedidoApp | null> {
    const [fila] = await this.baseDatos.consultar<FilaPedido>(
      `SELECT ${COLUMNAS} FROM pedidos_locales WHERE usuario_id = ? AND (clave = ? OR id_servidor = ?)`,
      [usuarioId, clave, clave],
    );
    return fila === undefined ? null : desdeJson(fila.datos, fila.envio, fila.error_envio);
  }

  async guardarNuevo(
    usuarioId: string,
    pedido: PedidoApp,
    solicitud: SolicitudPedido,
    ademas: readonly SentenciaSql[],
  ): Promise<void> {
    await this.baseDatos.ejecutarTransaccion([
      {
        sql:
          'INSERT INTO pedidos_locales (usuario_id, clave, id_servidor, envio, error_envio, solicitud, datos, ' +
          'creado_en, actualizado_en) VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, ?)',
        parametros: [
          usuarioId,
          pedido.clave,
          'PENDIENTE',
          JSON.stringify(solicitud),
          aJson(pedido),
          pedido.creadoEn,
          this.ahora(),
        ],
      },
      ...ademas,
    ]);
  }

  async solicitud(usuarioId: string, clave: string): Promise<SolicitudPedido | null> {
    const [fila] = await this.baseDatos.consultar<{ solicitud: string | null }>(
      'SELECT solicitud FROM pedidos_locales WHERE usuario_id = ? AND clave = ?',
      [usuarioId, clave],
    );
    return fila?.solicitud ? (JSON.parse(fila.solicitud) as SolicitudPedido) : null;
  }

  async marcarPorCancelar(usuarioId: string, clave: string): Promise<void> {
    const pedido = await this.buscar(usuarioId, clave);
    if (pedido === null) return;
    await this.baseDatos.ejecutar(
      'UPDATE pedidos_locales SET datos = ?, actualizado_en = ? WHERE usuario_id = ? AND clave = ?',
      [aJson({ ...pedido, cancelacionPendiente: true }), this.ahora(), usuarioId, clave],
    );
  }

  async pendientes(usuarioId: string): Promise<PedidoEnCola[]> {
    const filas = await this.baseDatos.consultar<{ clave: string; solicitud: string; datos: string }>(
      "SELECT clave, solicitud, datos FROM pedidos_locales WHERE usuario_id = ? AND envio = 'PENDIENTE' " +
        'AND solicitud IS NOT NULL ORDER BY creado_en, clave',
      [usuarioId],
    );
    return filas.map((f) => ({
      clave: f.clave,
      solicitud: JSON.parse(f.solicitud) as SolicitudPedido,
      cancelar: (JSON.parse(f.datos) as { cancelacionPendiente?: unknown }).cancelacionPendiente === true,
    }));
  }

  async marcarEnviado(usuarioId: string, clave: string, pedido: PedidoApp): Promise<void> {
    // Si la lista del servidor ya lo había traído con su id como clave, se deja una sola fila.
    await this.baseDatos.ejecutarTransaccion([
      {
        sql: 'DELETE FROM pedidos_locales WHERE usuario_id = ? AND id_servidor = ? AND clave <> ?',
        parametros: [usuarioId, pedido.idServidor, clave],
      },
      {
        sql:
          "UPDATE pedidos_locales SET envio = 'ENVIADO', error_envio = NULL, solicitud = NULL, id_servidor = ?, " +
          'datos = ?, actualizado_en = ? WHERE usuario_id = ? AND clave = ?',
        parametros: [pedido.idServidor, aJson(pedido), this.ahora(), usuarioId, clave],
      },
    ]);
  }

  async marcarRechazado(usuarioId: string, clave: string, motivo: string): Promise<void> {
    await this.baseDatos.ejecutar(
      "UPDATE pedidos_locales SET envio = 'RECHAZADO', error_envio = ?, actualizado_en = ? " +
        'WHERE usuario_id = ? AND clave = ?',
      [motivo, this.ahora(), usuarioId, clave],
    );
  }

  async registrarError(usuarioId: string, clave: string, motivo: string): Promise<void> {
    await this.baseDatos.ejecutar(
      'UPDATE pedidos_locales SET error_envio = ?, actualizado_en = ? WHERE usuario_id = ? AND clave = ?',
      [motivo, this.ahora(), usuarioId, clave],
    );
  }

  async guardarDelServidor(usuarioId: string, pedido: PedidoApp): Promise<void> {
    const ahora = this.ahora();
    // Se busca primero (el conteo de filas cambiadas no es fiable en todos los motores).
    const [existente] = await this.baseDatos.consultar<{ clave: string }>(
      'SELECT clave FROM pedidos_locales WHERE usuario_id = ? AND id_servidor = ?',
      [usuarioId, pedido.idServidor],
    );
    if (existente !== undefined) {
      await this.baseDatos.ejecutar(
        "UPDATE pedidos_locales SET envio = 'ENVIADO', error_envio = NULL, solicitud = NULL, datos = ?, " +
          'actualizado_en = ? WHERE usuario_id = ? AND clave = ?',
        [aJson({ ...pedido, clave: existente.clave }), ahora, usuarioId, existente.clave],
      );
      return;
    }
    await this.baseDatos.ejecutar(
      'INSERT OR REPLACE INTO pedidos_locales (usuario_id, clave, id_servidor, envio, error_envio, solicitud, ' +
        "datos, creado_en, actualizado_en) VALUES (?, ?, ?, 'ENVIADO', NULL, NULL, ?, ?, ?)",
      [usuarioId, pedido.clave, pedido.idServidor, aJson(pedido), pedido.creadoEn, ahora],
    );
  }

  async borrar(usuarioId: string, clave: string): Promise<void> {
    await this.baseDatos.ejecutar('DELETE FROM pedidos_locales WHERE usuario_id = ? AND clave = ?', [usuarioId, clave]);
  }

  async borrarDeCuenta(usuarioId: string): Promise<void> {
    await this.baseDatos.ejecutar('DELETE FROM pedidos_locales WHERE usuario_id = ?', [usuarioId]);
  }
}
