import { CuentaBancaria, DatosRegistroPago, DatosTransferencia, PagoServidor, RevisionComprobante } from '../../dominio/pago';

/** API de pagos (docs/contrato-api/pagos.md). Requiere conexión. */
export interface ApiPagos {
  /** `POST /pedidos/{id}/metodo-pago`: Recibido o Pago rechazado → Pendiente de pago. */
  elegirTransferencia(idPedido: string, idCambio: string): Promise<readonly CuentaBancaria[]>;
  /** D-191, el mismo punto con `EFECTIVO`: → Pago en revisión, a la espera del Vendedor. Idempotente por `idCambio`. */
  elegirEfectivo(idPedido: string, idCambio: string): Promise<void>;
  /** D-194, `POST /pedidos/{id}/comprobante/revision`: si la imagen parece un comprobante. No guarda nada. */
  revisarComprobante(idPedido: string, comprobante: Blob, nombre: string): Promise<RevisionComprobante>;
  /** `GET /pedidos/{id}/transferencia`. */
  transferencia(idPedido: string): Promise<DatosTransferencia>;
  /** `POST /pedidos/{id}/pagos` (multipart; idempotente por `idCambio`). */
  registrar(idPedido: string, idCambio: string, datos: DatosRegistroPago): Promise<PagoServidor>;
  /** `GET /pedidos/{id}/pagos`: del más nuevo al más viejo. */
  historial(idPedido: string): Promise<readonly PagoServidor[]>;
}
