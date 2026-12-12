/** Puerto de `GET /tienda` (docs/contrato-api/cuenta-y-politicas.md, RF-USU-08). */
export interface ApiTienda {
  /**
   * Nombre comercial que el Vendedor guarda en «Mi negocio» (D-119: encabezado de la revista).
   * `null` si la tienda todavía no está configurada (404 `TIENDA_NO_CONFIGURADA`).
   */
  nombreComercial(): Promise<string | null>;
}
