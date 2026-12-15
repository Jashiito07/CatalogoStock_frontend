import { FormatoReducido, ReductorImagen } from '../aplicacion/puertos/reductor-imagen.puerto';
import {
  IntentoReduccion,
  medidasReducidas,
  necesitaReduccion,
  nombreConExtension,
} from '../dominio/reducir-imagen';

/**
 * Adaptador con `createImageBitmap` y `<canvas>` (D-146). Todo ocurre en el celular: la foto
 * no sale del equipo hasta que se sube.
 */
export class ReductorImagenCanvas implements ReductorImagen {
  async reducir(
    archivo: File,
    opciones: { maxBytes: number; formato: FormatoReducido; intentos: readonly IntentoReduccion[] },
  ): Promise<File> {
    if (!necesitaReduccion(archivo.type, archivo.size, opciones.maxBytes)) {
      return archivo;
    }
    let imagen: ImageBitmap;
    try {
      imagen = await createImageBitmap(archivo);
    } catch {
      return archivo;
    }
    try {
      for (const intento of opciones.intentos) {
        const reducido = await this.dibujar(imagen, intento, opciones.formato);
        if (reducido?.type === opciones.formato && reducido.size <= opciones.maxBytes) {
          const extension = opciones.formato === 'image/webp' ? 'webp' : 'jpg';
          return new File([reducido], nombreConExtension(archivo.name, extension), {
            type: reducido.type,
            lastModified: archivo.lastModified,
          });
        }
      }
      return archivo;
    } finally {
      imagen.close();
    }
  }

  private async dibujar(
    imagen: ImageBitmap,
    intento: IntentoReduccion,
    formato: FormatoReducido,
  ): Promise<Blob | null> {
    const medidas = medidasReducidas(imagen.width, imagen.height, intento.lado);
    const lienzo = document.createElement('canvas');
    lienzo.width = medidas.ancho;
    lienzo.height = medidas.alto;
    const contexto = lienzo.getContext('2d');
    if (contexto === null) {
      return null;
    }
    // Fondo blanco: un PNG con transparencia no queda negro al pasarlo a JPEG.
    contexto.fillStyle = 'white';
    contexto.fillRect(0, 0, medidas.ancho, medidas.alto);
    contexto.drawImage(imagen, 0, 0, medidas.ancho, medidas.alto);
    return new Promise((resolver) => lienzo.toBlob(resolver, formato, intento.calidad));
  }
}
