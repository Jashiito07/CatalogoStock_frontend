import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { PluginListenerHandle } from '@capacitor/core';
import { Directory, DownloadFileOptions, ProgressListener } from '@capacitor/filesystem';
import { vi } from 'vitest';

import { URL_API } from '../../compartido/compartido.providers';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_DE_PRUEBA } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { ID_YANBAL } from '../pruebas/datos-de-prueba';
import {
  ArchivosCatalogoCapacitor,
  ES_PLATAFORMA_NATIVA,
  PLUGIN_ARCHIVOS,
  PLUGIN_VISOR,
  PluginArchivos,
  PluginVisor,
} from './archivos-catalogo.capacitor';

const URL_BASE = 'http://api.prueba:3100/api/v1';
const RUTA_PDF = `/api/v1/catalogos/${ID_YANBAL}/archivo`;
const URL_PDF = `http://api.prueba:3100${RUTA_PDF}`;
const RUTA_LOCAL = `catalogos/${ID_YANBAL}.pdf`;

/** Doble de `@capacitor/filesystem`: registra llamadas y permite emitir progreso. */
function crearPlugin() {
  let oyente: ProgressListener | null = null;
  const quitarOyente = vi.fn(async () => undefined);
  const plugin = {
    descargas: [] as DownloadFileOptions[],
    respuestas: [] as (Error | null)[],
    downloadFile: vi.fn(async (opciones: DownloadFileOptions) => {
      plugin.descargas.push(opciones);
      oyente?.({ url: opciones.url, bytes: 50, contentLength: 200 });
      const respuesta = plugin.respuestas.shift() ?? null;
      if (respuesta) throw respuesta;
      return { path: `/data/files/${opciones.path}` };
    }),
    addListener: vi.fn(async (_evento: 'progress', funcion: ProgressListener) => {
      oyente = funcion;
      return { remove: quitarOyente } satisfies PluginListenerHandle;
    }),
    getUri: vi.fn(async () => ({ uri: `file:///data/files/${RUTA_LOCAL}` })),
    deleteFile: vi.fn(async () => undefined),
    stat: vi.fn(async () => {
      throw new Error('File does not exist');
    }),
    mkdir: vi.fn(async () => undefined),
    quitarOyente,
  };
  return plugin;
}

describe('ArchivosCatalogoCapacitor (DEC-24, D-65)', () => {
  let plugin: ReturnType<typeof crearPlugin>;
  let visor: { openDocumentFromLocalPath: ReturnType<typeof vi.fn> };
  let apiUsuarios: ReturnType<typeof crearApiFalsa>;

  async function crear(nativa: boolean): Promise<ArchivosCatalogoCapacitor> {
    const gestor = new GestorSesion(apiUsuarios, new AlmacenSesionEnMemoria(SESION_DE_PRUEBA));
    await gestor.restaurar();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: URL_API, useValue: URL_BASE },
        { provide: GestorSesion, useValue: gestor },
        { provide: ES_PLATAFORMA_NATIVA, useValue: nativa },
        { provide: PLUGIN_ARCHIVOS, useValue: plugin as unknown as PluginArchivos },
        { provide: PLUGIN_VISOR, useValue: visor as unknown as PluginVisor },
      ],
    });
    return TestBed.inject(ArchivosCatalogoCapacitor);
  }

  beforeEach(() => {
    plugin = crearPlugin();
    visor = { openDocumentFromLocalPath: vi.fn(async () => undefined) };
    apiUsuarios = crearApiFalsa();
    apiUsuarios.renovar.mockResolvedValue({ ...SESION_DE_PRUEBA, tokenAcceso: 'acceso-2' });
  });

  it('descarga en Directory.Data/catalogos/<id>.pdf con el token y el progreso', async () => {
    const archivos = await crear(true);
    const avances: (number | null)[] = [];

    const ruta = await archivos.descargar(ID_YANBAL, RUTA_PDF, (f) => avances.push(f));

    expect(ruta).toBe(RUTA_LOCAL);
    expect(archivos.guardaEnDispositivo).toBe(true);
    expect(plugin.mkdir).toHaveBeenCalledWith({
      path: 'catalogos',
      directory: Directory.Data,
      recursive: true,
    });
    expect(plugin.descargas[0]).toEqual({
      url: URL_PDF,
      path: RUTA_LOCAL,
      directory: Directory.Data,
      recursive: true,
      progress: true,
      headers: { Authorization: 'Bearer acceso-1' },
    });
    expect(avances).toEqual([0.25, 1]);
    expect(plugin.quitarOyente).toHaveBeenCalled();
  });

  it('ante 401 renueva la sesión una vez y repite con el token nuevo (D-09)', async () => {
    plugin.respuestas.push(new Error('Error downloading file: Server returned HTTP response code: 401'));
    const archivos = await crear(true);

    await archivos.descargar(ID_YANBAL, RUTA_PDF, () => undefined);

    expect(apiUsuarios.renovar).toHaveBeenCalledTimes(1);
    expect(plugin.descargas.map((d) => d.headers)).toEqual([
      { Authorization: 'Bearer acceso-1' },
      { Authorization: 'Bearer acceso-2' },
    ]);
  });

  it('si la descarga falla borra el archivo a medias y no renueva por otros errores', async () => {
    plugin.respuestas.push(new Error('Error downloading file: Unable to resolve host'));
    plugin.stat.mockResolvedValueOnce({} as never);
    const archivos = await crear(true);

    await expect(archivos.descargar(ID_YANBAL, RUTA_PDF, () => undefined)).rejects.toThrow(
      'Unable to resolve host',
    );
    expect(apiUsuarios.renovar).not.toHaveBeenCalled();
    expect(plugin.deleteFile).toHaveBeenCalledWith({ path: RUTA_LOCAL, directory: Directory.Data });
    expect(plugin.quitarOyente).toHaveBeenCalled();
  });

  it('rechaza un id que podría salir de la carpeta de catálogos', async () => {
    const archivos = await crear(true);
    await expect(archivos.descargar('../x', RUTA_PDF, () => undefined)).rejects.toThrow();
    await expect(archivos.abrir('../../base.db')).rejects.toThrow();
    await expect(archivos.borrar('otra/ruta.pdf')).rejects.toThrow();
    expect(plugin.downloadFile).not.toHaveBeenCalled();
    expect(plugin.deleteFile).not.toHaveBeenCalled();
  });

  it('S-14: con una URL de otro servidor no descarga nada ni envía el token', async () => {
    const archivos = await crear(true);

    await expect(
      archivos.descargar(ID_YANBAL, 'https://otro.host/catalogo.pdf', () => undefined),
    ).rejects.toMatchObject({ codigo: 'ERROR_INTERNO' });
    expect(plugin.downloadFile).not.toHaveBeenCalled();
  });

  it('abre el PDF con el visor del teléfono usando la uri de Filesystem.getUri', async () => {
    const archivos = await crear(true);

    await archivos.abrir(RUTA_LOCAL);

    expect(plugin.getUri).toHaveBeenCalledWith({ path: RUTA_LOCAL, directory: Directory.Data });
    expect(visor.openDocumentFromLocalPath).toHaveBeenCalledWith({
      path: `file:///data/files/${RUTA_LOCAL}`,
    });
  });

  it('borrar no falla si el archivo ya no existe', async () => {
    plugin.deleteFile.mockRejectedValueOnce(new Error('File does not exist'));
    const archivos = await crear(true);

    await expect(archivos.borrar(RUTA_LOCAL)).resolves.toBeUndefined();
  });

  it('navegador: descarga el blob con HttpClient y lo abre en una pestaña nueva', async () => {
    const archivos = await crear(false);
    const controlador = TestBed.inject(HttpTestingController);
    const pestana = { location: { href: '' }, close: vi.fn() };
    const abrirVentana = vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
    const crearUrl = vi.fn(() => 'blob:catalogo');
    const revocarUrl = vi.fn();
    const urlOriginal = { crear: URL.createObjectURL, revocar: URL.revokeObjectURL };
    URL.createObjectURL = crearUrl;
    URL.revokeObjectURL = revocarUrl;
    const avances: (number | null)[] = [];
    try {
      const promesa = archivos.abrirEnLinea(RUTA_PDF, (f) => avances.push(f));
      const peticion = controlador.expectOne(URL_PDF);
      expect(peticion.request.responseType).toBe('blob');
      peticion.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
      await promesa;

      expect(archivos.guardaEnDispositivo).toBe(false);
      expect(abrirVentana).toHaveBeenCalledWith('', '_blank');
      expect(pestana.location.href).toBe('blob:catalogo');
      expect(avances.at(-1)).toBe(1);
      expect(plugin.downloadFile).not.toHaveBeenCalled();
      controlador.verify();
    } finally {
      abrirVentana.mockRestore();
      URL.createObjectURL = urlOriginal.crear;
      URL.revokeObjectURL = urlOriginal.revocar;
    }
  });

  it('navegador: si la descarga falla cierra la pestaña vacía', async () => {
    const archivos = await crear(false);
    const controlador = TestBed.inject(HttpTestingController);
    const pestana = { location: { href: '' }, close: vi.fn() };
    const abrirVentana = vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
    try {
      const promesa = archivos.abrirEnLinea(RUTA_PDF, () => undefined);
      controlador
        .expectOne(URL_PDF)
        .flush(new Blob(['{}']), { status: 404, statusText: 'Not Found' });

      await expect(promesa).rejects.toBeTruthy();
      expect(pestana.close).toHaveBeenCalled();
    } finally {
      abrirVentana.mockRestore();
    }
  });
});
