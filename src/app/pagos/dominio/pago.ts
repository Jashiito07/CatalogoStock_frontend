/**
 * Pagos por transferencia o en efectivo (D-191) en la app del Cliente (F7; contrato pagos.md). TypeScript
 * puro. **El servidor decide:** un comprobante nunca confirma un pago (RN-01); estas validaciones
 * solo evitan enviar algo que el servidor va a rechazar.
 */
import { Dinero } from '../../compartido/dominio/dinero';
import type { EstadoPedido } from '../../pedidos/dominio/pedido';

export type TipoCuenta = 'AHORROS' | 'CORRIENTE';
export type EstadoPago = 'EN_REVISION' | 'CONFIRMADO' | 'RECHAZADO';

/** D-196: `MIXTO` es una parte por transferencia y el resto en efectivo. */
export type MetodoPago = 'TRANSFERENCIA' | 'EFECTIVO' | 'MIXTO';

/** D-194: qué parece la imagen según el servidor. Solo sirve para avisar. */
export type LecturaComprobante = 'PARECE' | 'NO_PARECE' | 'SIN_LEER';

export interface RevisionComprobante {
  readonly lectura: LecturaComprobante;
  /** El Cliente ya usó esta imagen en otro de sus pedidos. */
  readonly repetido: boolean;
}

/** D-189: qué pasó con el dinero de un pedido cancelado; lo registra el Vendedor. */
export type Devolucion = 'PENDIENTE' | 'DEVUELTO' | 'SIN_DINERO';

export interface CuentaBancaria {
  readonly id: string;
  readonly banco: string;
  readonly tipo: TipoCuenta;
  readonly numero: string;
  readonly titular: string;
  readonly identificacion: string;
}

export interface PagoServidor {
  readonly id: string;
  readonly pedidoId: string;
  readonly metodo: MetodoPago;
  readonly estado: EstadoPago;
  readonly monto: string;
  /** D-196: el resto en efectivo de un pago mixto; `null` o ausente en los demás. */
  readonly montoEfectivo?: string | null;
  /** D-196: lo que se devuelve al cancelar; ausente en un servidor anterior. */
  readonly montoRecibido?: string;
  readonly totalPedido: string;
  readonly montoCoincide: boolean;
  readonly fecha: string;
  /** D-193: `null` si no la escribió, o en efectivo. */
  readonly referencia: string | null;
  /** `null` en efectivo. */
  readonly comprobante: { readonly tipo: string; readonly tamanioBytes: number } | null;
  readonly motivoRechazo: string | null;
  readonly creadoEn: string;
  readonly revisadoEn: string | null;
  /** Ausente si el servidor todavía no la envía. */
  readonly devolucion?: Devolucion | null;
  /** D-191: el Vendedor aceptó el efectivo y aún no lo recibe. */
  readonly porCobrar?: boolean;
}

export interface DatosTransferencia {
  /** Total del pedido como texto decimal («25.00»). */
  readonly total: string;
  readonly cuentas: readonly CuentaBancaria[];
}

/** Lo que el Cliente escribe al registrar su transferencia (RF-PAG-03, RF-PAG-04). */
export interface DatosRegistroPago {
  readonly monto: string;
  readonly fecha: string;
  /** D-193: vacía si el Cliente no la tiene. */
  readonly referencia: string;
  readonly comprobante: Blob;
  readonly nombreComprobante: string;
  /** D-196: transfiere `monto` y paga el resto en efectivo. */
  readonly mixto?: boolean;
}

/**
 * En qué paso del pago está el pedido, según su estado oficial (DERCA, sección 6):
 * - `SIN_PAGO`: aún no se envía o no aplica.
 * - `CANCELADO`: solo informa qué pasó con el dinero, si hubo un pago (D-189).
 * - `ESPERA_REVISION`: en revisión; primero responde el Vendedor (D-124).
 * - `ELEGIR`: Recibido; elige transferencia o efectivo (RF-PAG-01, D-191).
 * - `REGISTRAR`: Pendiente de pago; ve las cuentas y registra la transferencia (RF-PAG-02 a 04).
 * - `VERIFICANDO`: Pago en revisión; espera que el Vendedor vea la transferencia (RF-PAG-05, RN-01) o acepte el efectivo.
 * - `RECHAZADO`: Pago rechazado; puede volver a pagar (PA-05).
 * - `PAGADO`: Pago confirmado, efectivo aceptado, o más adelante.
 */
export type EtapaPago = 'SIN_PAGO' | 'CANCELADO' | 'ESPERA_REVISION' | 'ELEGIR' | 'REGISTRAR' | 'VERIFICANDO' | 'RECHAZADO' | 'PAGADO';

export function etapaPago(estado: EstadoPedido, enRevision: boolean): EtapaPago {
  switch (estado) {
    case 'RECIBIDO':
      return enRevision ? 'ESPERA_REVISION' : 'ELEGIR';
    case 'PENDIENTE_PAGO':
      return enRevision ? 'ESPERA_REVISION' : 'REGISTRAR';
    case 'PAGO_EN_REVISION':
      return 'VERIFICANDO';
    case 'PAGO_RECHAZADO':
      return enRevision ? 'ESPERA_REVISION' : 'RECHAZADO';
    case 'PAGO_CONFIRMADO':
    case 'CONFIRMADO':
    case 'PREPARADO':
    case 'ENTREGADO':
      return 'PAGADO';
    case 'CANCELADO':
      return 'CANCELADO';
    default:
      return 'SIN_PAGO';
  }
}

/** PA-13: JPG, PNG o PDF de hasta 5 MB (el servidor lo vuelve a comprobar por su contenido). */
export const TAMANIO_MAXIMO_COMPROBANTE = 5 * 1024 * 1024;
export const TIPOS_COMPROBANTE = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const ACEPTA_COMPROBANTE = 'image/jpeg,image/png,application/pdf';

export const MENSAJE_COMPROBANTE_FALTA = 'Adjunta la foto o el PDF del comprobante.';
export const MENSAJE_COMPROBANTE_TIPO = 'El comprobante debe ser una foto JPG o PNG, o un PDF.';
export const MENSAJE_COMPROBANTE_TAMANIO = 'El comprobante no puede superar los 5 MB.';
export const MENSAJE_MONTO = 'Escribe el monto transferido, por ejemplo 25.50.';
export const MENSAJE_PARTE = 'Escribe menos que el total: el resto lo pagas en efectivo.';
export const MENSAJE_REFERENCIA = 'La referencia lleva de 3 a 40 letras, números, - o /. Si no la tienes, déjala vacía.';
export const MENSAJE_FECHA = 'Elige la fecha de la transferencia (no puede ser futura).';

export function validarComprobante(archivo: { type: string; size: number } | null): string | null {
  if (archivo === null) return MENSAJE_COMPROBANTE_FALTA;
  if (!(TIPOS_COMPROBANTE as readonly string[]).includes(archivo.type)) return MENSAJE_COMPROBANTE_TIPO;
  if (archivo.size > TAMANIO_MAXIMO_COMPROBANTE) return MENSAJE_COMPROBANTE_TAMANIO;
  return null;
}

/** Acepta coma o punto decimal y lo deja como «25.50»; `null` si no es un monto válido. */
export function normalizarMonto(texto: string): string | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros = '0', decimales = ''] = limpio.split('.');
  const normalizado = `${Number(enteros)}.${decimales.padEnd(2, '0')}`;
  return normalizado === '0.00' ? null : normalizado;
}

/** D-196: lo que queda en efectivo («4.00»), o `null` si la parte transferida no es menor que el total. */
export function restoEnEfectivo(total: string, transferido: string | null): string | null {
  if (transferido === null) return null;
  const resto = Dinero.desdeTexto(total).restarHastaCero(Dinero.desdeTexto(transferido));
  return resto.esCero() ? null : resto.aTexto();
}

/** D-193: es opcional. */
export function validarReferencia(texto: string): string | null {
  return /^([A-Za-z0-9\-/]{3,40})?$/.test(texto.trim()) ? null : MENSAJE_REFERENCIA;
}

/** Hoy en Ecuador continental (UTC−5), `AAAA-MM-DD`. */
export function hoyEnEcuador(ahora: Date): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function validarFecha(fecha: string, ahora: Date): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha <= hoyEnEcuador(ahora) ? null : MENSAJE_FECHA;
}

export function etiquetaTipoCuenta(tipo: TipoCuenta): string {
  return tipo === 'AHORROS' ? 'Ahorros' : 'Corriente';
}

/** «$25.00», o «$6.00 + $4.00 en efectivo» en un pago mixto (D-196). */
export function montosPago(pago: PagoServidor): string {
  return pago.montoEfectivo ? `$${pago.monto} + $${pago.montoEfectivo} en efectivo` : `$${pago.monto}`;
}

/** «Ref. 0012345», «Sin referencia» o «En efectivo». */
export function detallePago(pago: PagoServidor): string {
  if (pago.metodo === 'EFECTIVO') return 'En efectivo';
  return pago.referencia === null ? 'Sin referencia' : `Ref. ${pago.referencia}`;
}

const ETIQUETAS_ESTADO_PAGO: Readonly<Record<EstadoPago, string>> = {
  EN_REVISION: 'En revisión',
  CONFIRMADO: 'Confirmado',
  RECHAZADO: 'Rechazado',
};

export function etiquetaEstadoPago(pago: PagoServidor): string {
  if (pago.porCobrar === true) return pago.metodo === 'MIXTO' ? 'Falta el efectivo' : 'Pagas al recibir';
  return ETIQUETAS_ESTADO_PAGO[pago.estado] ?? pago.estado;
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string';
}

export function esCuentaBancaria(valor: unknown): valor is CuentaBancaria {
  if (typeof valor !== 'object' || valor === null) return false;
  const c = valor as Record<string, unknown>;
  return (
    esTexto(c['id']) &&
    esTexto(c['banco']) &&
    (c['tipo'] === 'AHORROS' || c['tipo'] === 'CORRIENTE') &&
    esTexto(c['numero']) &&
    esTexto(c['titular']) &&
    esTexto(c['identificacion'])
  );
}

export function esPagoServidor(valor: unknown): valor is PagoServidor {
  if (typeof valor !== 'object' || valor === null) return false;
  const p = valor as Record<string, unknown>;
  const comprobante = p['comprobante'] as Record<string, unknown> | null | undefined;
  const efectivo = p['metodo'] === 'EFECTIVO';
  return (
    esTexto(p['id']) &&
    esTexto(p['pedidoId']) &&
    (efectivo || p['metodo'] === 'TRANSFERENCIA' || (p['metodo'] === 'MIXTO' && esTexto(p['montoEfectivo']))) &&
    (p['estado'] === 'EN_REVISION' || p['estado'] === 'CONFIRMADO' || p['estado'] === 'RECHAZADO') &&
    esTexto(p['monto']) &&
    esTexto(p['totalPedido']) &&
    typeof p['montoCoincide'] === 'boolean' &&
    esTexto(p['fecha']) &&
    (p['referencia'] === null || esTexto(p['referencia'])) &&
    (efectivo ? comprobante === null : typeof comprobante === 'object' && esTexto(comprobante?.['tipo'])) &&
    (p['motivoRechazo'] === null || esTexto(p['motivoRechazo'])) &&
    esTexto(p['creadoEn'])
  );
}

export function esRevisionComprobante(valor: unknown): valor is RevisionComprobante {
  if (typeof valor !== 'object' || valor === null) return false;
  const r = valor as Record<string, unknown>;
  return (
    (r['lectura'] === 'PARECE' || r['lectura'] === 'NO_PARECE' || r['lectura'] === 'SIN_LEER') &&
    typeof r['repetido'] === 'boolean'
  );
}
