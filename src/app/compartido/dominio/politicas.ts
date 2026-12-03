/**
 * Direcciones públicas de las políticas (RF-USU-07, contrato cuenta-y-politicas §2). Las
 * sirve el mismo servidor de la API fuera de `/api/v1`, así que se derivan del origen de la
 * API: funcionan también sin consultar `GET /api/v1/politicas`. TypeScript puro.
 */
export interface UrlsPoliticas {
  readonly privacidad: string;
  readonly terminos: string;
  readonly eliminarCuenta: string;
}

export function urlsPoliticasDe(urlApi: string): UrlsPoliticas {
  const origen = new URL(urlApi).origin;
  return {
    privacidad: `${origen}/politicas/privacidad`,
    terminos: `${origen}/politicas/terminos`,
    eliminarCuenta: `${origen}/politicas/eliminar-cuenta`,
  };
}
