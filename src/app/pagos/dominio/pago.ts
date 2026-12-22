/**
 * Pagos por transferencia en la app del Cliente (F7; contrato pagos.md; D-120 a D-124). TypeScript
 * puro. **El servidor decide:** un comprobante nunca confirma un pago (RN-01); estas validaciones
 * solo evitan enviar algo que el servidor va a rechazar.
 */
import type { EstadoPedido } from '../../pedidos/dominio/pedido';

export type TipoCuenta = 'AHORROS' | 'CORRIENTE';
export type EstadoPago = 'EN_REVISION' | 'CONFIRMADO' | 'RECHAZADO';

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
  readonly metodo: 'TRANSFERENCIA';
  readonly estado: EstadoPago;
  readonly monto: string;
  readonly totalPedido: string;
  readonly montoCoincide: boolean;
  readonly fecha: string;
  readonly referencia: string;
  readonly comprobante: { readonly tipo: string; readonly tamanioBytes: number };
  readonly motivoRechazo: string | null;
  readonly creadoEn: string;
  readonly revisadoEn: string | null;
  /** Ausente si el servidor todavía no la envía. */
  readonly devolucion?: Devolucion | null;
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
  readonly referencia: string;
  readonly comprobante: Blob;
  readonly nombreComprobante: string;
}

/**
 * En qué paso del pago está el pedido, según su estado oficial (DERCA, sección 6):
 * - `SIN_PAGO`: aún no se envía o no aplica.
 * - `CANCELADO`: solo informa qué pasó con el dinero, si hubo un pago (D-189).
 * - `ESPERA_REVISION`: en revisión; primero responde el Vendedor (D-124).
 * - `ELEGIR`: Recibido; puede elegir transferencia (RF-PAG-01).
 * - `REGISTRAR`: Pendiente de pago; ve las cuentas y registra la transferencia (RF-PAG-02 a 04).
 * - `VERIFICANDO`: Pago en revisión; espera al Vendedor (RF-PAG-05, RN-01).
 * - `RECHAZADO`: Pago rechazado; puede volver a pagar (PA-05).
 * - `PAGADO`: Pago confirmado o más adelante.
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
export const MENSAJE_REFERENCIA = 'Escribe el número de referencia (3 a 40 letras, números, - o /).';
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

export function validarReferencia(texto: string): string | null {
  return /^[A-Za-z0-9\-/]{3,40}$/.test(texto.trim()) ? null : MENSAJE_REFERENCIA;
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

const ETIQUETAS_ESTADO_PAGO: Readonly<Record<EstadoPago, string>> = {
  EN_REVISION: 'En revisión',
  CONFIRMADO: 'Confirmado',
  RECHAZADO: 'Rechazado',
};

export function etiquetaEstadoPago(estado: EstadoPago): string {
  return ETIQUETAS_ESTADO_PAGO[estado] ?? estado;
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
  return (
    esTexto(p['id']) &&
    esTexto(p['pedidoId']) &&
    (p['estado'] === 'EN_REVISION' || p['estado'] === 'CONFIRMADO' || p['estado'] === 'RECHAZADO') &&
    esTexto(p['monto']) &&
    esTexto(p['totalPedido']) &&
    typeof p['montoCoincide'] === 'boolean' &&
    esTexto(p['fecha']) &&
    esTexto(p['referencia']) &&
    typeof comprobante === 'object' &&
    comprobante !== null &&
    esTexto(comprobante['tipo']) &&
    (p['motivoRechazo'] === null || esTexto(p['motivoRechazo'])) &&
    esTexto(p['creadoEn'])
  );
}
