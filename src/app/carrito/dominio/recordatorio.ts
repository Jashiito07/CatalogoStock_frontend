/**
 * Recordatorio del carrito olvidado (D-180). Solo dentro de la app: sin notificaciones push (D-101).
 * TypeScript puro.
 */

const HORA = 3_600_000;

/** Horas sin tocar el carrito para recordarlo. */
export const HORAS_PARA_RECORDAR = 3;
/** «Ahora no»: horas sin volver a mostrarlo en Inicio. */
export const HORAS_DE_SILENCIO = 24;

/** Horas completas entre dos fechas; `null` si alguna no es válida o el reloj retrocedió. */
function horasEntre(desde: string | null, ahora: Date): number | null {
  if (desde === null) return null;
  const pasado = (ahora.getTime() - Date.parse(desde)) / HORA;
  return Number.isFinite(pasado) && pasado >= 0 ? Math.floor(pasado) : null;
}

/** Horas que lleva olvidado un carrito con productos disponibles; `null` si todavía no es un olvido. */
export function horasOlvidado(unidades: number, ultimoCambio: string | null, ahora: Date): number | null {
  const horas = unidades > 0 ? horasEntre(ultimoCambio, ahora) : null;
  return horas !== null && horas >= HORAS_PARA_RECORDAR ? horas : null;
}

export function estaSilenciado(silenciadoEn: string | null, ahora: Date): boolean {
  const horas = horasEntre(silenciadoEn, ahora);
  return horas !== null && horas < HORAS_DE_SILENCIO;
}

/** «Tienes 3 productos en tu carrito desde hace 2 días.» */
export function textoDelOlvido(unidades: number, horas: number): string {
  const dias = Math.floor(horas / 24);
  const tiempo = dias >= 1 ? `${dias} ${dias === 1 ? 'día' : 'días'}` : `${horas} horas`;
  return `Tienes ${unidades} ${unidades === 1 ? 'producto' : 'productos'} en tu carrito desde hace ${tiempo}.`;
}
