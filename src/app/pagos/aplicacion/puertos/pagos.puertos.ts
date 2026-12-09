import { CuentaBancaria, DatosRegistroPago, DatosTransferencia, PagoServidor } from '../../dominio/pago';

/** API de pagos (docs/contrato-api/pagos.md). Requiere conexión. */
export interface ApiPagos {
  /** `POST /pedidos/{id}/metodo-pago`: Recibido o Pago rechazado → Pendiente de pago. */
  elegirTransferencia(idPedido: string, idCambio: string): Promise<readonly CuentaBancaria[]>;
  /** `GET /pedidos/{id}/transferencia`. */
  transferencia(idPedido: string): Promise<DatosTransferencia>;
  /** `POST /pedidos/{id}/pagos` (multipart; idempotente por `idCambio`). */
  registrar(idPedido: string, idCambio: string, datos: DatosRegistroPago): Promise<PagoServidor>;
  /** `GET /pedidos/{id}/pagos`: del más nuevo al más viejo. */
  historial(idPedido: string): Promise<readonly PagoServidor[]>;
}
