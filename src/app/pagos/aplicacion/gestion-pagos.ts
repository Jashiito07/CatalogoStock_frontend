import type { Conectividad } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { CuentaBancaria, DatosRegistroPago, DatosTransferencia, PagoServidor } from '../dominio/pago';
import { ApiPagos } from './puertos/pagos.puertos';

export const MENSAJE_SIN_CONEXION = 'Necesitas conexión a internet para pagar.';
export const MENSAJE_ERROR_PAGO = 'No pudimos completar el pago. Inténtalo de nuevo.';

/** Error para mostrar al Cliente tal cual, sin detalles técnicos. */
export class ErrorPago extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorPago';
  }
}

const MENSAJES_POR_CODIGO: Readonly<Record<string, string>> = {
  SIN_CUENTAS_BANCARIAS:
    'Tu vendedor todavía no registró una cuenta para transferencias. Escríbele para coordinar el pago.',
  PEDIDO_EN_REVISION: 'Tu vendedor está revisando tu pedido; podrás pagar cuando responda.',
  TRANSICION_NO_PERMITIDA: 'El estado de tu pedido cambió. Actualiza para ver lo nuevo.',
  TIPO_NO_ADMITIDO: 'El comprobante debe ser una foto JPG o PNG, o un PDF.',
  ARCHIVO_DEMASIADO_GRANDE: 'El comprobante no puede superar los 5 MB.',
  PEDIDO_NO_ENCONTRADO: 'No encontramos este pedido. Actualiza tus pedidos.',
  DEMASIADAS_SOLICITUDES: 'Hiciste muchos intentos. Espera un momento y vuelve a intentar.',
};

/** Texto claro para cualquier error de pago (400 con el mensaje del campo, 409, 413, 415…). */
export function mensajeDeErrorDePago(error: unknown): string {
  if (error instanceof ErrorPago) return error.message;
  if (error instanceof ErrorSinConexion) return MENSAJE_SIN_CONEXION;
  if (error instanceof ErrorApi) {
    const porCodigo = MENSAJES_POR_CODIGO[error.codigo];
    if (porCodigo !== undefined) return porCodigo;
    const campo = error.erroresDeCampo[0]?.errores[0];
    if (error.estado === 400 && campo !== undefined) return campo;
  }
  return MENSAJE_ERROR_PAGO;
}

/**
 * Pagos por transferencia del Cliente (F7, RF-PAG-01 a RF-PAG-05). Todo requiere conexión (AGENTS:
 * subir comprobantes). Registrar reutiliza el mismo UUID en cada reintento del mismo pedido hasta
 * que el servidor lo recibe, así un doble envío no crea dos pagos (RNF-07).
 */
export class GestionPagos {
  private readonly idsPendientes = new Map<string, string>();

  constructor(
    private readonly api: ApiPagos,
    private readonly conectividad: Conectividad,
    private readonly generarId: () => string,
  ) {}

  async elegirTransferencia(idPedido: string): Promise<readonly CuentaBancaria[]> {
    await this.exigirConexion();
    return this.api.elegirTransferencia(idPedido, this.generarId());
  }

  async transferencia(idPedido: string): Promise<DatosTransferencia> {
    await this.exigirConexion();
    return this.api.transferencia(idPedido);
  }

  async historial(idPedido: string): Promise<readonly PagoServidor[]> {
    await this.exigirConexion();
    return this.api.historial(idPedido);
  }

  async registrar(idPedido: string, datos: DatosRegistroPago): Promise<PagoServidor> {
    await this.exigirConexion();
    let idCambio = this.idsPendientes.get(idPedido);
    if (idCambio === undefined) {
      idCambio = this.generarId();
      this.idsPendientes.set(idPedido, idCambio);
    }
    try {
      const pago = await this.api.registrar(idPedido, idCambio, datos);
      this.idsPendientes.delete(idPedido);
      return pago;
    } catch (error) {
      // Si el servidor rechazó los datos, el próximo intento es otro cambio.
      if (error instanceof ErrorApi && error.estado < 500) this.idsPendientes.delete(idPedido);
      throw error;
    }
  }

  private async exigirConexion(): Promise<void> {
    if (!(await this.conectividad.estaConectado())) throw new ErrorPago(MENSAJE_SIN_CONEXION);
  }
}
