import { IntentoReduccion } from '../../dominio/reducir-imagen';

/** Formato de salida: los comprobantes van en JPEG porque el servidor no acepta WebP (PA-13). */
export type FormatoReducido = 'image/jpeg' | 'image/webp';

/**
 * Reduce una foto que pesa más de `maxBytes` (D-146). Si no hace falta o no se puede, devuelve
 * el mismo archivo y la validación de siempre muestra el aviso.
 */
export interface ReductorImagen {
  reducir(
    archivo: File,
    opciones: { maxBytes: number; formato: FormatoReducido; intentos: readonly IntentoReduccion[] },
  ): Promise<File>;
}
