/**
 * Reducción de fotos pesadas antes de subirlas (D-146). Funciones puras: el dibujo vive en
 * `infraestructura/reductor-imagen.canvas.ts`.
 */

/** Un intento de reducción: lado mayor en píxeles y calidad de 0 a 1. */
export interface IntentoReduccion {
  readonly lado: number;
  readonly calidad: number;
}

/**
 * Comprobantes: del más nítido al más liviano. El lado es grande para que se sigan leyendo el
 * monto, la fecha y la referencia (RN-02).
 */
export const INTENTOS_COMPROBANTE: readonly IntentoReduccion[] = [
  { lado: 2400, calidad: 0.85 },
  { lado: 2000, calidad: 0.8 },
  { lado: 1600, calidad: 0.75 },
];

/** Fotos que el navegador sabe dibujar. Los PDF nunca se tocan. */
export const TIPOS_REDUCIBLES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Medidas que caben en `lado` sin deformar la imagen; nunca la agranda. */
export function medidasReducidas(
  ancho: number,
  alto: number,
  lado: number,
): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= lado || mayor <= 0) {
    return { ancho, alto };
  }
  const escala = lado / mayor;
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  };
}

/** Solo se reduce una foto que pasa del límite. */
export function necesitaReduccion(tipo: string, bytes: number, maxBytes: number): boolean {
  return TIPOS_REDUCIBLES.includes(tipo) && bytes > maxBytes;
}

/** «comprobante.png» + «jpg» → «comprobante.jpg». */
export function nombreConExtension(nombre: string, extension: string): string {
  const punto = nombre.lastIndexOf('.');
  const base = punto > 0 ? nombre.slice(0, punto) : nombre;
  return `${base}.${extension}`;
}
