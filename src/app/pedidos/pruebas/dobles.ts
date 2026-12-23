import { vi } from 'vitest';

import { SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { ApiPedidos, PedidoEnCola, RepositorioPedidosLocales } from '../aplicacion/puertos/pedidos.puertos';
import { PedidoApp, PedidoServidor, SolicitudPedido } from '../dominio/pedido';

/** Dobles de prueba del módulo pedidos. Datos ficticios. */

interface Fila {
  pedido: PedidoApp;
  solicitud: SolicitudPedido | null;
}

/** Repositorio en memoria con el mismo comportamiento que SQLite (por cuenta, D-89). */
export class RepositorioPedidosEnMemoria implements RepositorioPedidosLocales {
  readonly filas = new Map<string, Fila[]>();

  /** Lo que se ejecuta en la misma transacción que guarda el pedido (APP-05). */
  constructor(private readonly aplicar: (sentencias: readonly SentenciaSql[]) => Promise<void> = async () => undefined) {}

  private de(usuarioId: string): Fila[] {
    const lista = this.filas.get(usuarioId) ?? [];
    this.filas.set(usuarioId, lista);
    return lista;
  }

  async listar(usuarioId: string): Promise<PedidoApp[]> {
    return this.de(usuarioId)
      .map((f) => f.pedido)
      .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  }

  async buscar(usuarioId: string, clave: string): Promise<PedidoApp | null> {
    return this.de(usuarioId).find((f) => f.pedido.clave === clave || f.pedido.idServidor === clave)?.pedido ?? null;
  }

  async guardarNuevo(usuarioId: string, pedido: PedidoApp, solicitud: SolicitudPedido, ademas: readonly SentenciaSql[]): Promise<void> {
    await this.aplicar(ademas);
    this.de(usuarioId).push({ pedido, solicitud });
  }

  async solicitud(usuarioId: string, clave: string): Promise<SolicitudPedido | null> {
    return this.de(usuarioId).find((f) => f.pedido.clave === clave)?.solicitud ?? null;
  }

  async marcarPorCancelar(usuarioId: string, clave: string): Promise<void> {
    this.actualizar(usuarioId, clave, (f) => ({ ...f, pedido: { ...f.pedido, cancelacionPendiente: true } }));
  }

  async pendientes(usuarioId: string): Promise<PedidoEnCola[]> {
    return this.de(usuarioId)
      .filter((f) => f.pedido.envio === 'PENDIENTE' && f.solicitud !== null)
      .map((f) => ({
        clave: f.pedido.clave,
        solicitud: f.solicitud as SolicitudPedido,
        cancelar: f.pedido.cancelacionPendiente === true,
      }));
  }

  private actualizar(usuarioId: string, clave: string, cambio: (f: Fila) => Fila): void {
    this.filas.set(usuarioId, this.de(usuarioId).map((f) => (f.pedido.clave === clave ? cambio(f) : f)));
  }

  async marcarEnviado(usuarioId: string, clave: string, pedido: PedidoApp): Promise<void> {
    this.filas.set(usuarioId, this.de(usuarioId).filter((f) => f.pedido.clave === clave || f.pedido.idServidor !== pedido.idServidor));
    this.actualizar(usuarioId, clave, () => ({ pedido, solicitud: null }));
  }

  async marcarRechazado(usuarioId: string, clave: string, motivo: string): Promise<void> {
    this.actualizar(usuarioId, clave, (f) => ({ ...f, pedido: { ...f.pedido, envio: 'RECHAZADO', errorEnvio: motivo } }));
  }

  async registrarError(usuarioId: string, clave: string, motivo: string): Promise<void> {
    this.actualizar(usuarioId, clave, (f) => ({ ...f, pedido: { ...f.pedido, errorEnvio: motivo } }));
  }

  async guardarDelServidor(usuarioId: string, pedido: PedidoApp): Promise<void> {
    const existente = this.de(usuarioId).find((f) => f.pedido.idServidor === pedido.idServidor);
    if (existente) {
      this.actualizar(usuarioId, existente.pedido.clave, () => ({ pedido: { ...pedido, clave: existente.pedido.clave }, solicitud: null }));
    } else {
      this.de(usuarioId).push({ pedido, solicitud: null });
    }
  }

  async borrar(usuarioId: string, clave: string): Promise<void> {
    this.filas.set(usuarioId, this.de(usuarioId).filter((f) => f.pedido.clave !== clave));
  }

  async borrarDeCuenta(usuarioId: string): Promise<void> {
    this.filas.delete(usuarioId);
  }
}

/** Respuesta del servidor para una solicitud (precios del servidor = los vistos). */
export function pedidoServidor(solicitud: SolicitudPedido, parcial: Partial<PedidoServidor> = {}): PedidoServidor {
  const lineas = solicitud.lineas.map((l, i) => ({
    id: `0e0e0e0e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    tipo: l.tipo,
    nombre: l.tipo === 'INMEDIATA' ? `Producto ${l.productoId.slice(0, 4)}` : `Código ${l.codigos.join(' + ')}`,
    codigos: l.tipo === 'ENCARGO' ? l.codigos : [],
    cantidad: l.cantidad,
    precioUnitario: l.precioVisto,
    total: (Number(l.precioVisto) * l.cantidad).toFixed(2),
    senal: null,
    precioAnterior: null,
  }));
  const suma = (tipo: string) =>
    lineas.filter((l) => l.tipo === tipo).reduce((s, l) => s + Number(l.total), 0).toFixed(2);
  return {
    id: '9a8b7c6d-1111-4222-8333-444455556666',
    numero: 'P-000001',
    estado: 'RECIBIDO',
    enRevision: false,
    nota: solicitud.nota ?? null,
    destinatario: solicitud.destinatario ?? null,
    notaRevision: null,
    subtotalInmediata: suma('INMEDIATA'),
    subtotalEncargo: suma('ENCARGO'),
    total: (Number(suma('INMEDIATA')) + Number(suma('ENCARGO'))).toFixed(2),
    creadoEnDispositivo: solicitud.creadoEnDispositivo,
    cancelacion: null,
    lineas,
    ...parcial,
  };
}

export function crearApiPedidosFalsa() {
  const recibidos: PedidoServidor[] = [];
  // RNF-07: el mismo idCambio devuelve el mismo pedido.
  const porCambio = new Map<string, PedidoServidor>();
  return {
    recibidos,
    crear: vi.fn<ApiPedidos['crear']>(async (solicitud) => {
      const existente = porCambio.get(solicitud.idCambio);
      if (existente) return existente;
      const pedido = pedidoServidor(solicitud, {
        id: `9a8b7c6d-1111-4222-8333-${String(recibidos.length + 1).padStart(12, '0')}`,
        numero: `P-${String(recibidos.length + 1).padStart(6, '0')}`,
      });
      recibidos.push(pedido);
      porCambio.set(solicitud.idCambio, pedido);
      return pedido;
    }),
    listar: vi.fn<ApiPedidos['listar']>(async () => [...recibidos].reverse()),
    // D-116 / D-147: cantidad 0 quita la línea y el total se recalcula.
    modificar: vi.fn<ApiPedidos['modificar']>(async (id, _idCambio, cambios) => {
      const pedido = recibidos.find((p) => p.id === id);
      if (!pedido) throw new Error('no existe');
      const quitar = new Set(cambios.filter((c) => c.cantidad === 0).map((c) => c.id));
      const lineas = pedido.lineas.filter((l) => !quitar.has(l.id ?? ''));
      const suma = (tipo: string) =>
        lineas.filter((l) => l.tipo === tipo).reduce((s, l) => s + Number(l.total), 0).toFixed(2);
      const modificado: PedidoServidor = {
        ...pedido,
        lineas,
        subtotalInmediata: suma('INMEDIATA'),
        subtotalEncargo: suma('ENCARGO'),
        total: (Number(suma('INMEDIATA')) + Number(suma('ENCARGO'))).toFixed(2),
      };
      recibidos.splice(recibidos.indexOf(pedido), 1, modificado);
      return modificado;
    }),
    cancelar: vi.fn<ApiPedidos['cancelar']>(async (id) => {
      const pedido = recibidos.find((p) => p.id === id);
      if (!pedido) throw new Error('no existe');
      const cancelado: PedidoServidor = { ...pedido, estado: 'CANCELADO', cancelacion: { por: 'CLIENTE', motivo: null } };
      recibidos.splice(recibidos.indexOf(pedido), 1, cancelado);
      return cancelado;
    }),
  } satisfies ApiPedidos & { recibidos: PedidoServidor[] };
}
