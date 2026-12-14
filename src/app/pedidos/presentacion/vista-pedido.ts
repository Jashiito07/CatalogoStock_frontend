import { Dinero } from '../../compartido/dominio/dinero';
import { esCancelable, EstadoPedido, ETIQUETAS_ESTADO, LineaPedido, PedidoApp } from '../dominio/pedido';

type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

/** Color del estado (escala de PrimeNG; el texto cumple RNF-11). */
const SEVERIDAD: Readonly<Record<EstadoPedido, Severidad>> = {
  PENDIENTE_SINCRONIZACION: 'warn',
  RECIBIDO: 'info',
  PENDIENTE_PAGO: 'warn',
  PAGO_EN_REVISION: 'info',
  PAGO_CONFIRMADO: 'success',
  PAGO_RECHAZADO: 'danger',
  CONFIRMADO: 'success',
  PREPARADO: 'success',
  ENTREGADO: 'success',
  CANCELADO: 'secondary',
};

export interface VistaLineaPedido {
  readonly nombre: string;
  readonly detalle: string;
  readonly total: string;
  readonly aviso: string | null;
  readonly cambioPrecio: string | null;
}

export interface VistaPedido {
  readonly clave: string;
  readonly titulo: string;
  readonly estado: string;
  readonly severidad: Severidad;
  readonly fecha: string;
  readonly total: string;
  readonly subtotalInmediata: string;
  readonly subtotalEncargo: string;
  /** FID: «Premio solicitado» mientras no llega al servidor; el descuento cuando ya lo aplicó. */
  readonly premio: { readonly descuento: string | null } | null;
  /** D-137: «Desct. por promociones» del servidor; `null` si no hay. */
  readonly promociones: string | null;
  readonly inmediata: readonly VistaLineaPedido[];
  readonly encargo: readonly VistaLineaPedido[];
  readonly nota: string | null;
  readonly enRevision: boolean;
  readonly notaRevision: string | null;
  /** RN-06 / CA-16: aún no llega al servidor. */
  readonly pendienteEnvio: boolean;
  readonly rechazo: string | null;
  readonly cancelado: string | null;
  readonly cancelable: boolean;
  readonly unidades: number;
}

const enDolares = (d: Dinero) => `$${d.aTexto()}`;

const FORMATO_FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

function linea(l: LineaPedido): VistaLineaPedido {
  const codigos = l.codigos.length === 0 ? '' : ` · Código ${l.codigos.join(' + ')}`;
  return {
    nombre: l.nombre,
    detalle: `${l.cantidad} × ${l.precioUnitario === null ? 'precio por confirmar' : enDolares(l.precioUnitario)}${codigos}`,
    total: enDolares(l.total),
    aviso:
      l.senal === 'SIN_STOCK'
        ? 'No hay stock suficiente: tu vendedor te propondrá una alternativa o una fecha.'
        : l.senal === 'CODIGO_NO_VIGENTE'
          ? 'Este código ya no está en el catálogo vigente: tu vendedor lo revisará.'
          : null,
    cambioPrecio: l.precioAnterior === null ? null : `El precio cambió (antes ${enDolares(l.precioAnterior)})`,
  };
}

export function aVistaPedido(pedido: PedidoApp): VistaPedido {
  const fecha = new Date(pedido.creadoEn);
  return {
    clave: pedido.clave,
    titulo: pedido.numero === null ? 'Pedido sin enviar' : `Pedido ${pedido.numero}`,
    estado: ETIQUETAS_ESTADO[pedido.estado],
    severidad: SEVERIDAD[pedido.estado],
    fecha: Number.isNaN(fecha.getTime()) ? '' : FORMATO_FECHA.format(fecha),
    total: enDolares(pedido.total),
    subtotalInmediata: enDolares(pedido.subtotalInmediata),
    subtotalEncargo: enDolares(pedido.subtotalEncargo),
    promociones: pedido.descuentoPromociones.esCero() ? null : enDolares(pedido.descuentoPromociones),
    premio: pedido.premioFidelidad
      ? { descuento: pedido.idServidor === null ? null : enDolares(pedido.descuentoFidelidad) }
      : null,
    inmediata: pedido.lineas.filter((l) => l.tipo === 'INMEDIATA').map(linea),
    encargo: pedido.lineas.filter((l) => l.tipo === 'ENCARGO').map(linea),
    nota: pedido.nota,
    enRevision: pedido.enRevision,
    notaRevision: pedido.notaRevision,
    pendienteEnvio: pedido.envio === 'PENDIENTE',
    rechazo: pedido.envio === 'RECHAZADO' ? (pedido.errorEnvio ?? 'Tu vendedor no pudo recibir este pedido.') : null,
    cancelado:
      pedido.cancelado === null
        ? null
        : pedido.cancelado.por === 'VENDEDOR'
          ? `Lo canceló tu vendedor${pedido.cancelado.motivo ? `: ${pedido.cancelado.motivo}` : '.'}`
          : 'Lo cancelaste tú.',
    cancelable: pedido.envio !== 'ENVIADO' || esCancelable(pedido.estado),
    unidades: pedido.lineas.reduce((suma, l) => suma + l.cantidad, 0),
  };
}
