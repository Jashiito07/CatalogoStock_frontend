/**
 * Puerto del ingreso con Google en el dispositivo (D-83). Abre la ventana de Google y
 * devuelve el **ID token**: un comprobante firmado por Google que la app solo reenvía al
 * servidor, que es quien lo verifica. La app nunca ve la clave de Gmail.
 */
export interface ProveedorGoogle {
  /** `false` en `http://<IP>` o si falta el ID de cliente: el botón no se muestra. */
  readonly disponible: boolean;
  /** `true` si la app se abrió al volver de Google (web, D-207): falta terminar el ingreso. */
  readonly vuelveDeGoogle: boolean;
  /**
   * Lanza `ErrorGoogleCancelado` si la persona cierra la ventana y
   * `ErrorGoogleNoDisponible` si Google no entrega el comprobante.
   */
  obtenerIdToken(): Promise<string>;
}
