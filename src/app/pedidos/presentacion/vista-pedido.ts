import { textoRegalo } from '../../carrito/presentacion/vista-carrito';
import { Dinero } from '../../compartido/dominio/dinero';
import { describirEntrega } from '../dominio/entrega';
import { esCancelable, EstadoPedido, ETIQUETAS_ESTADO, LineaPedido, lineasPorDecidir, PedidoApp } from '../dominio/pedido';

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
  /** Id del servidor; `null` mientras no se envía. */
  readonly id: string | null;
  /** D-147: el Cliente debe elegir esperar o quitarla antes de pagar. */
  readonly porDecidir: boolean;
  readonly nombre: string;
  readonly detalle: string;
  /** D-182: «Incluye gratis: …»; `null` si no trae nada. */
  readonly regalo: string | null;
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
  /** D-184: «María López · +593… · Manta»; `null` si lo recibe quien lo hizo. */
  readonly recibe: string | null;
  /** D-195: `null` en pedidos anteriores. */
  readonly entrega: {
    readonly texto: string;
    readonly delivery: string | null;
    /** Encomienda: lo que cuesta, aparte del total; `null` en los demás. */
    readonly encomienda: string | null;
    readonly faltaUbicacion: boolean;
  } | null;
  readonly enRevision: boolean;
  readonly notaRevision: string | null;
  /** RN-06 / CA-16: aún no llega al servidor. */
  readonly pendienteEnvio: boolean;
  /** APP-01: se intentó enviar sin respuesta; tu vendedor pudo haberlo recibido. */
  readonly quizasRecibido: boolean;
  /** APP-01: cancelado en el celular; falta avisar al servidor. */
  readonly cancelacionPendiente: boolean;
  readonly rechazo: string | null;
  readonly cancelado: string | null;
  readonly cancelable: boolean;
  readonly unidades: number;
}

const enDolares = (d: Dinero) => `$${d.aTexto()}`;

const FORMATO_FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short' });

/** D-147: el aviso de una línea sin stock según en qué va el pedido. */
function avisoSinStock(pedido: PedidoApp, porDecidir: boolean): string {
  if (pedido.enRevision) return 'No hay stock suficiente: tu vendedor te propondrá una alternativa o una fecha.';
  if (porDecidir) return 'Tu vendedor no lo tiene ahora. ¿Esperas a que llegue o lo quitas del pedido?';
  return 'Esperando que llegue: tu vendedor lo apartará para ti y luego confirmará el pedido.';
}

function linea(pedido: PedidoApp, l: LineaPedido): VistaLineaPedido {
  const codigos = l.codigos.length === 0 ? '' : ` · Código ${l.codigos.join(' + ')}`;
  const porDecidir = lineasPorDecidir(pedido).includes(l);
  return {
    id: l.id,
    porDecidir,
    nombre: l.nombre,
    detalle: `${l.cantidad} × ${l.precioUnitario === null ? 'precio por confirmar' : enDolares(l.precioUnitario)}${codigos}`,
    regalo: textoRegalo(l.regalo ?? null, l.cantidad),
    total: enDolares(l.total),
    aviso:
      l.senal === 'SIN_STOCK'
        ? avisoSinStock(pedido, porDecidir)
        : l.senal === 'CODIGO_NO_VIGENTE'
          ? 'Este código ya no está en el catálogo vigente: tu vendedor lo revisará.'
          : null,
    cambioPrecio: l.precioAnterior === null ? null : `El precio cambió (antes ${enDolares(l.precioAnterior)})`,
  };
}

function vistaEntrega(pedido: PedidoApp): VistaPedido['entrega'] {
  const e = pedido.entrega;
  if (!e) return null;
  const costo = Dinero.desdeTexto(e.costo);
  const terminado = pedido.estado === 'ENTREGADO' || pedido.estado === 'CANCELADO';
  return {
    texto: describirEntrega(e),
    delivery: costo.esCero() ? null : enDolares(costo),
    encomienda:
      e.tipo !== 'ENCOMIENDA'
        ? null
        : e.costoEncomienda === null
          ? 'La encomienda se paga aparte. Tu vendedor te dirá cuánto cuesta.'
          : `La encomienda cuesta $${e.costoEncomienda} y se paga aparte de este total.`,
    faltaUbicacion: e.ubicacionPorWhatsapp && !terminado,
  };
}

export function aVistaPedido(pedido: PedidoApp): VistaPedido {
  const fecha = new Date(pedido.creadoEn);
  const porCancelar = pedido.envio === 'PENDIENTE' && pedido.cancelacionPendiente === true;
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
    inmediata: pedido.lineas.filter((l) => l.tipo === 'INMEDIATA').map((l) => linea(pedido, l)),
    encargo: pedido.lineas.filter((l) => l.tipo === 'ENCARGO').map((l) => linea(pedido, l)),
    nota: pedido.nota,
    recibe: pedido.destinatario
      ? [pedido.destinatario.nombre, pedido.destinatario.telefono, pedido.destinatario.ciudad].join(' · ')
      : null,
    entrega: vistaEntrega(pedido),
    enRevision: pedido.enRevision,
    notaRevision: pedido.notaRevision,
    pendienteEnvio: pedido.envio === 'PENDIENTE' && !porCancelar,
    quizasRecibido: pedido.envio === 'PENDIENTE' && pedido.errorEnvio !== null,
    cancelacionPendiente: porCancelar,
    rechazo: pedido.envio === 'RECHAZADO' ? (pedido.errorEnvio ?? 'Tu vendedor no pudo recibir este pedido.') : null,
    cancelado:
      pedido.cancelado === null
        ? null
        : pedido.cancelado.por === 'VENDEDOR'
          ? `Lo canceló tu vendedor${pedido.cancelado.motivo ? `: ${pedido.cancelado.motivo}` : '.'}`
          : 'Lo cancelaste tú.',
    cancelable: !porCancelar && (pedido.envio !== 'ENVIADO' || esCancelable(pedido.estado)),
    unidades: pedido.lineas.reduce((suma, l) => suma + l.cantidad, 0),
  };
}
