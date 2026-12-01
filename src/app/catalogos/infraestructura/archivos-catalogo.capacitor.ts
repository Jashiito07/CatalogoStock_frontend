import { HttpClient, HttpEventType } from '@angular/common/http';
import { DOCUMENT, inject, Injectable, InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { FileViewer, FileViewerPlugin } from '@capacitor/file-viewer';
import { Directory, Filesystem, FilesystemPlugin } from '@capacitor/filesystem';

import { URL_API } from '../../compartido/compartido.providers';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { ArchivosCatalogo, OyenteProgreso } from '../aplicacion/puertos/archivos-catalogo.puerto';
import { esIdCatalogo } from '../dominio/catalogo';
import { resolverUrlArchivo } from './api-catalogos.http';

/** Lo que se usa de `@capacitor/filesystem` (se reemplaza en las pruebas). */
export type PluginArchivos = Pick<
  FilesystemPlugin,
  'downloadFile' | 'addListener' | 'getUri' | 'deleteFile' | 'stat' | 'mkdir'
>;

/** Lo que se usa de `@capacitor/file-viewer`. */
export type PluginVisor = Pick<FileViewerPlugin, 'openDocumentFromLocalPath'>;

export const PLUGIN_ARCHIVOS = new InjectionToken<PluginArchivos>('PLUGIN_ARCHIVOS', {
  providedIn: 'root',
  factory: () => Filesystem,
});

export const PLUGIN_VISOR = new InjectionToken<PluginVisor>('PLUGIN_VISOR', {
  providedIn: 'root',
  factory: () => FileViewer,
});

/** `true` en Android/iOS; `false` en el navegador. */
export const ES_PLATAFORMA_NATIVA = new InjectionToken<boolean>('ES_PLATAFORMA_NATIVA', {
  providedIn: 'root',
  factory: () => Capacitor.getPlatform() !== 'web',
});

/** Carpeta de los PDF dentro del almacenamiento privado de la app (`Directory.Data`). */
export const CARPETA_CATALOGOS = 'catalogos';

/** Solo se abren o borran archivos de la carpeta de catálogos (nunca otra ruta). */
const PATRON_RUTA_LOCAL = /^catalogos\/[A-Za-z0-9-]{1,64}\.pdf$/;

/** Tiempo que el navegador conserva el PDF en memoria tras abrirlo en otra pestaña. */
export const VIDA_URL_WEB_MS = 60_000;

/** El plugin informa el estado HTTP en el mensaje («…response code: 401…»). */
function esNoAutorizado(error: unknown): boolean {
  return error instanceof Error && /\b401\b/u.test(error.message);
}

function rutaLocalDe(id: string): string {
  if (!esIdCatalogo(id)) throw new Error('Identificador de catálogo inválido.');
  return `${CARPETA_CATALOGOS}/${id}.pdf`;
}

function validarRutaLocal(rutaLocal: string): string {
  if (!PATRON_RUTA_LOCAL.test(rutaLocal)) throw new Error('Ruta de catálogo inválida.');
  return rutaLocal;
}

function fraccion(bytes: number, total: number): number | null {
  return total > 0 ? Math.min(1, Math.max(0, bytes / total)) : null;
}

/**
 * Adaptador de archivos de catálogo (DEC-24: `@capacitor/filesystem` y
 * `@capacitor/file-viewer`).
 *
 * - Android: `Filesystem.downloadFile` con `Authorization: Bearer` y progreso, guardado en
 *   `Directory.Data/catalogos/<id>.pdf`; se abre con el visor de PDF del teléfono. Si el token
 *   de acceso venció (401), renueva la sesión una vez y repite (D-09).
 * - Navegador: descarga el PDF como blob con `HttpClient` (el interceptor pone el token) y lo
 *   abre en una pestaña nueva, sin guardarlo.
 */
@Injectable({ providedIn: 'root' })
export class ArchivosCatalogoCapacitor implements ArchivosCatalogo {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);
  private readonly gestor = inject(GestorSesion);
  private readonly documento = inject(DOCUMENT);
  private readonly archivos = inject(PLUGIN_ARCHIVOS);
  private readonly visor = inject(PLUGIN_VISOR);

  readonly guardaEnDispositivo = inject(ES_PLATAFORMA_NATIVA);

  async descargar(id: string, urlArchivo: string, alProgresar: OyenteProgreso): Promise<string> {
    const ruta = rutaLocalDe(id);
    const url = resolverUrlArchivo(this.urlApi, urlArchivo);
    await this.crearCarpeta();
    const oyente = await this.archivos.addListener('progress', (avance) => {
      if (avance.url === url) alProgresar(fraccion(avance.bytes, avance.contentLength));
    });
    try {
      const token = this.gestor.actual()?.tokenAcceso ?? null;
      try {
        await this.descargarCon(url, ruta, token);
      } catch (error) {
        if (token === null || !esNoAutorizado(error)) throw error;
        const sesion = await this.gestor.renovar(token);
        await this.descargarCon(url, ruta, sesion.tokenAcceso);
      }
      alProgresar(1);
      return ruta;
    } catch (error) {
      // Un archivo a medias no debe quedar ocupando espacio.
      await this.borrar(ruta).catch(() => undefined);
      throw error;
    } finally {
      await oyente.remove();
    }
  }

  async abrir(rutaLocal: string): Promise<void> {
    const { uri } = await this.archivos.getUri({
      path: validarRutaLocal(rutaLocal),
      directory: Directory.Data,
    });
    await this.visor.openDocumentFromLocalPath({ path: uri });
  }

  async abrirEnLinea(urlArchivo: string, alProgresar: OyenteProgreso): Promise<void> {
    const vista = this.documento.defaultView;
    if (vista === null) throw new Error('No hay ventana para abrir el catálogo.');
    // La pestaña se abre ya, mientras dura el gesto del Cliente, para que no la bloqueen.
    const pestana = vista.open('', '_blank');
    try {
      const blob = await this.descargarBlob(resolverUrlArchivo(this.urlApi, urlArchivo), alProgresar);
      const enlace = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (pestana) pestana.location.href = enlace;
      else vista.open(enlace, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(enlace), VIDA_URL_WEB_MS);
    } catch (error) {
      pestana?.close();
      throw error;
    }
  }

  async borrar(rutaLocal: string): Promise<void> {
    const path = validarRutaLocal(rutaLocal);
    try {
      await this.archivos.deleteFile({ path, directory: Directory.Data });
    } catch (error) {
      // Si el archivo ya no existe, no hay nada que borrar.
      const existe = await this.archivos.stat({ path, directory: Directory.Data }).then(
        () => true,
        () => false,
      );
      if (existe) throw error;
    }
  }

  private async descargarCon(url: string, ruta: string, token: string | null): Promise<void> {
    await this.archivos.downloadFile({
      url,
      path: ruta,
      directory: Directory.Data,
      recursive: true,
      progress: true,
      headers: token === null ? {} : { Authorization: `Bearer ${token}` },
    });
  }

  /** En Android `recursive` no siempre crea la carpeta: se asegura antes de descargar. */
  private async crearCarpeta(): Promise<void> {
    try {
      await this.archivos.mkdir({ path: CARPETA_CATALOGOS, directory: Directory.Data, recursive: true });
    } catch {
      // Ya existe.
    }
  }

  private descargarBlob(url: string, alProgresar: OyenteProgreso): Promise<Blob> {
    return new Promise<Blob>((resolver, rechazar) => {
      this.http
        .get(url, { responseType: 'blob', observe: 'events', reportProgress: true })
        .subscribe({
          next: (evento) => {
            if (evento.type === HttpEventType.DownloadProgress) {
              alProgresar(fraccion(evento.loaded, evento.total ?? 0));
            } else if (evento.type === HttpEventType.Response) {
              if (evento.body === null) rechazar(new Error('El servidor no envió el catálogo.'));
              else {
                alProgresar(1);
                resolver(evento.body);
              }
            }
          },
          error: (error: unknown) => rechazar(convertirErrorHttp(error)),
        });
    });
  }
}
