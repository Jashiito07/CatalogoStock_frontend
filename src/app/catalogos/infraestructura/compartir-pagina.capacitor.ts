import { inject, Injectable, InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem, FilesystemPlugin } from '@capacitor/filesystem';
import { Share, SharePlugin } from '@capacitor/share';

import { CompartirPagina } from '../aplicacion/puertos/compartir-pagina.puerto';

/** Lo que se usa de los plugins (se reemplaza en las pruebas). */
export interface PluginsCompartir {
  readonly nativo: boolean;
  readonly archivos: Pick<FilesystemPlugin, 'writeFile'>;
  readonly compartir: Pick<SharePlugin, 'share'>;
  /** Convierte la imagen de la página en JPEG (canvas del navegador). */
  readonly aJpeg: (urlImagen: string) => Promise<Blob>;
  /** Navegador: `navigator.share` y `window.open`. */
  readonly navegador: {
    puedeCompartir(archivo: File): boolean;
    compartir(datos: { files: File[]; text: string }): Promise<void>;
    abrir(url: string): void;
  };
}

export const PLUGINS_COMPARTIR = new InjectionToken<PluginsCompartir>('PLUGINS_COMPARTIR', {
  providedIn: 'root',
  factory: () => ({
    nativo: Capacitor.isNativePlatform(),
    archivos: Filesystem,
    compartir: Share,
    aJpeg,
    navegador: {
      puedeCompartir: (archivo) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] }),
      compartir: (datos) => navigator.share(datos),
      abrir: (url) => void window.open(url, '_blank', 'noopener'),
    },
  }),
});

/** Calidad del JPEG que se envía (WhatsApp no muestra bien las imágenes WebP como foto). */
const CALIDAD_JPEG = 0.88;

async function aJpeg(urlImagen: string): Promise<Blob> {
  const original = await (await fetch(urlImagen)).blob();
  const mapa = await createImageBitmap(original);
  const lienzo = document.createElement('canvas');
  lienzo.width = mapa.width;
  lienzo.height = mapa.height;
  const contexto = lienzo.getContext('2d');
  if (contexto === null) return original;
  contexto.fillStyle = '#fff';
  contexto.fillRect(0, 0, lienzo.width, lienzo.height);
  contexto.drawImage(mapa, 0, 0);
  return new Promise((resolver) => lienzo.toBlob((b) => resolver(b ?? original), 'image/jpeg', CALIDAD_JPEG));
}

function aBase64(blob: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).replace(/^data:[^,]*,/, ''));
    lector.onerror = () => rechazar(lector.error ?? new Error('No se pudo leer la imagen.'));
    lector.readAsDataURL(blob);
  });
}

/**
 * D-140: en el celular guarda la página como JPEG en la caché de la app y abre el menú de compartir
 * de Android (`@capacitor/share`), donde el Cliente elige WhatsApp. En el navegador usa la función
 * de compartir del sistema si admite archivos; si no, abre WhatsApp solo con el texto.
 */
@Injectable({ providedIn: 'root' })
export class CompartirPaginaCapacitor implements CompartirPagina {
  private readonly plugins = inject(PLUGINS_COMPARTIR);

  async compartir(urlImagen: string, texto: string, nombreArchivo: string): Promise<boolean> {
    const imagen = await this.plugins.aJpeg(urlImagen);
    try {
      if (this.plugins.nativo) {
        const { uri } = await this.plugins.archivos.writeFile({
          path: `compartir/${nombreArchivo}`,
          data: await aBase64(imagen),
          directory: Directory.Cache,
          recursive: true,
        });
        await this.plugins.compartir.share({ text: texto, files: [uri], dialogTitle: 'Enviar página' });
        return true;
      }
      const archivo = new File([imagen], nombreArchivo, { type: 'image/jpeg' });
      if (this.plugins.navegador.puedeCompartir(archivo)) {
        await this.plugins.navegador.compartir({ files: [archivo], text: texto });
        return true;
      }
    } catch {
      // Cancelado por el Cliente o sin app para compartir: no es un error.
      return false;
    }
    this.plugins.navegador.abrir(`https://wa.me/?text=${encodeURIComponent(texto)}`);
    return false;
  }
}
