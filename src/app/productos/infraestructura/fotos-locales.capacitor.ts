import { inject, Injectable, InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem, FilesystemPlugin } from '@capacitor/filesystem';

import { BASE_DATOS_LOCAL } from '../../compartido/compartido.providers';
import { FotosLocales } from '../aplicacion/puertos/catalogo-local.puerto';
import { nombreArchivoFoto } from '../dominio/catalogo-local';

/** Lo que se usa de `@capacitor/filesystem` (se reemplaza en las pruebas). */
export type PluginArchivosFotos = Pick<FilesystemPlugin, 'downloadFile' | 'getUri' | 'deleteFile' | 'mkdir'>;

export const PLUGIN_ARCHIVOS_FOTOS = new InjectionToken<PluginArchivosFotos>('PLUGIN_ARCHIVOS_FOTOS', {
  providedIn: 'root',
  factory: () => Filesystem,
});

/** `true` en Android; `false` en el navegador, donde no se guardan fotos. */
export const GUARDA_FOTOS_EN_DISPOSITIVO = new InjectionToken<boolean>('GUARDA_FOTOS_EN_DISPOSITIVO', {
  providedIn: 'root',
  factory: () => Capacitor.getPlatform() !== 'web',
});

/** Carpeta de las fotos dentro del almacenamiento privado de la app (`Directory.Data`). */
export const CARPETA_FOTOS = 'fotos';

/** Convierte una ruta `file://` en una URL que el WebView puede mostrar (se reemplaza en pruebas). */
export const CONVERTIR_RUTA_ARCHIVO = new InjectionToken<(ruta: string) => string>(
  'CONVERTIR_RUTA_ARCHIVO',
  { providedIn: 'root', factory: () => (ruta: string) => Capacitor.convertFileSrc(ruta) },
);

/** SQLite admite un número limitado de parámetros por consulta: se consulta por tramos. */
const TRAMO = 200;

interface FilaFoto {
  readonly url_remota: string;
  readonly ruta_local: string;
}

/**
 * Fotos del catálogo en el dispositivo (D-80, `@capacitor/filesystem`). Las imágenes son
 * públicas (D-46): se descargan sin token. Solo escribe y borra dentro de `fotos/`, con el
 * nombre de archivo del servidor (`<uuid>.jpg`, `<uuid>-m.jpg`). En el navegador no guarda
 * nada: se muestran las fotos del servidor.
 */
@Injectable({ providedIn: 'root' })
export class FotosLocalesCapacitor implements FotosLocales {
  private readonly archivos = inject(PLUGIN_ARCHIVOS_FOTOS);
  private readonly baseDatos = inject(BASE_DATOS_LOCAL);
  private readonly convertir = inject(CONVERTIR_RUTA_ARCHIVO);
  readonly guardaEnDispositivo = inject(GUARDA_FOTOS_EN_DISPOSITIVO);

  private carpetaLista: Promise<void> | null = null;
  private baseUri: Promise<string> | null = null;

  async guardar(urlRemota: string): Promise<void> {
    if (!this.guardaEnDispositivo) return;
    const nombre = nombreArchivoFoto(urlRemota);
    if (nombre === null) return;
    const [existente] = await this.baseDatos.consultar<FilaFoto>(
      'SELECT url_remota, ruta_local FROM fotos_locales WHERE url_remota = ?',
      [urlRemota],
    );
    if (existente) return;
    const ruta = `${CARPETA_FOTOS}/${nombre}`;
    await this.asegurarCarpeta();
    await this.archivos.downloadFile({ url: urlRemota, path: ruta, directory: Directory.Data, recursive: true });
    await this.baseDatos.ejecutar(
      'INSERT OR REPLACE INTO fotos_locales (url_remota, ruta_local, guardada_en) VALUES (?, ?, ?)',
      [urlRemota, ruta, new Date().toISOString()],
    );
  }

  async resolver(urlsRemotas: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const resultado = new Map<string, string>();
    if (!this.guardaEnDispositivo || urlsRemotas.length === 0) return resultado;
    const filas: FilaFoto[] = [];
    const unicas = [...new Set(urlsRemotas)];
    for (let i = 0; i < unicas.length; i += TRAMO) {
      const tramo = unicas.slice(i, i + TRAMO);
      filas.push(
        ...(await this.baseDatos.consultar<FilaFoto>(
          `SELECT url_remota, ruta_local FROM fotos_locales WHERE url_remota IN (${tramo.map(() => '?').join(', ')})`,
          tramo,
        )),
      );
    }
    if (filas.length === 0) return resultado;
    const base = await this.uriBase();
    for (const fila of filas) {
      const nombre = fila.ruta_local.slice(CARPETA_FOTOS.length + 1);
      resultado.set(fila.url_remota, this.convertir(`${base}/${nombre}`));
    }
    return resultado;
  }

  async conservarSolo(urlsRemotas: readonly string[]): Promise<void> {
    if (!this.guardaEnDispositivo) return;
    const conservar = new Set(urlsRemotas);
    const filas = await this.baseDatos.consultar<FilaFoto>('SELECT url_remota, ruta_local FROM fotos_locales');
    for (const fila of filas) {
      if (conservar.has(fila.url_remota)) continue;
      if (/^fotos\/[0-9a-f-]{36}(-m)?\.(jpg|png|webp)$/i.test(fila.ruta_local)) {
        await this.archivos.deleteFile({ path: fila.ruta_local, directory: Directory.Data }).catch(() => undefined);
      }
      await this.baseDatos.ejecutar('DELETE FROM fotos_locales WHERE url_remota = ?', [fila.url_remota]);
    }
  }

  /** En Android `recursive` no siempre crea la carpeta: se asegura una vez. */
  private asegurarCarpeta(): Promise<void> {
    this.carpetaLista ??= this.archivos
      .mkdir({ path: CARPETA_FOTOS, directory: Directory.Data, recursive: true })
      .then(
        () => undefined,
        () => undefined, // ya existe
      );
    return this.carpetaLista;
  }

  private uriBase(): Promise<string> {
    this.baseUri ??= this.archivos
      .getUri({ path: CARPETA_FOTOS, directory: Directory.Data })
      .then((r) => r.uri.replace(/\/$/, ''));
    return this.baseUri;
  }
}
