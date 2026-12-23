/** Puerto de `GET /tienda` (docs/contrato-api/cuenta-y-politicas.md, RF-USU-08). */
export interface ApiTienda {
  /**
   * Nombre comercial que el Vendedor guarda en «Mi negocio» (D-119: encabezado de la revista).
   * `null` si la tienda todavía no está configurada (404 `TIENDA_NO_CONFIGURADA`).
   */
  nombreComercial(): Promise<string | null>;
  /**
   * F9 (RF-WAP-03): WhatsApp de la vendedora (E.164) para enviarle el pedido. `null` si no lo registró
   * o la tienda no está configurada (D-142: entonces el Cliente elige el contacto).
   */
  whatsapp(): Promise<string | null>;
  /** D-195: costo del delivery y ciudad donde se hace. `null` si la tienda no está configurada. */
  delivery(): Promise<{ readonly costo: string; readonly ciudad: string | null } | null>;
}
