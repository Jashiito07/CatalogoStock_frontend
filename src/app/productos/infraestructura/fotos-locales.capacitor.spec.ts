import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { BASE_DATOS_LOCAL } from '../../compartido/compartido.providers';
import {
  CONVERTIR_RUTA_ARCHIVO,
  FotosLocalesCapacitor,
  GUARDA_FOTOS_EN_DISPOSITIVO,
  PLUGIN_ARCHIVOS_FOTOS,
} from './fotos-locales.capacitor';

const UUID = '0f0e0d0c-0b0a-4908-8706-050403020100';
const MINI = `http://api/api/v1/imagenes/${UUID}-m.jpg`;

function preparar(nativa = true, filas: object[] = []) {
  const archivos = {
    downloadFile: vi.fn(async () => ({})),
    mkdir: vi.fn(async () => undefined),
    deleteFile: vi.fn(async () => undefined),
    getUri: vi.fn(async () => ({ uri: 'file:///datos/fotos' })),
    addListener: vi.fn(),
    stat: vi.fn(),
  };
  const base = {
    iniciar: async () => undefined,
    ejecutar: vi.fn(async () => ({ cambios: 1, ultimoId: null })),
    consultar: vi.fn(async () => filas),
    ejecutarTransaccion: async () => undefined,
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: PLUGIN_ARCHIVOS_FOTOS, useValue: archivos },
      { provide: BASE_DATOS_LOCAL, useValue: base },
      { provide: GUARDA_FOTOS_EN_DISPOSITIVO, useValue: nativa },
      { provide: CONVERTIR_RUTA_ARCHIVO, useValue: (ruta: string) => `capacitor://${ruta}` },
    ],
  });
  return { fotos: TestBed.inject(FotosLocalesCapacitor), archivos, base };
}

describe('FotosLocalesCapacitor (D-80)', () => {
  it('guarda la foto en fotos/<nombre del servidor> y la registra', async () => {
    const { fotos, archivos, base } = preparar();
    await fotos.guardar(MINI);
    expect(archivos.downloadFile).toHaveBeenCalledWith(
      expect.objectContaining({ url: MINI, path: `fotos/${UUID}-m.jpg` }),
    );
    expect(base.ejecutar).toHaveBeenCalledWith(
      expect.stringContaining('INSERT OR REPLACE INTO fotos_locales'),
      [MINI, `fotos/${UUID}-m.jpg`, expect.any(String)],
    );
  });

  it('no vuelve a bajar una foto ya guardada ni acepta URLs con otro nombre', async () => {
    const { fotos, archivos } = preparar(true, [{ url_remota: MINI, ruta_local: `fotos/${UUID}-m.jpg` }]);
    await fotos.guardar(MINI);
    await fotos.guardar('http://api/../../secreto.jpg');
    expect(archivos.downloadFile).not.toHaveBeenCalled();
  });

  it('resolver devuelve una fuente que el WebView puede mostrar', async () => {
    const { fotos } = preparar(true, [{ url_remota: MINI, ruta_local: `fotos/${UUID}-m.jpg` }]);
    const fuentes = await fotos.resolver([MINI]);
    expect(fuentes.get(MINI)).toBe(`capacitor://file:///datos/fotos/${UUID}-m.jpg`);
  });

  it('conservarSolo borra los archivos y filas que ya no se usan', async () => {
    const vieja = `http://api/api/v1/imagenes/${UUID}.jpg`;
    const { fotos, archivos, base } = preparar(true, [
      { url_remota: MINI, ruta_local: `fotos/${UUID}-m.jpg` },
      { url_remota: vieja, ruta_local: `fotos/${UUID}.jpg` },
    ]);
    await fotos.conservarSolo([MINI]);
    expect(archivos.deleteFile).toHaveBeenCalledTimes(1);
    expect(archivos.deleteFile).toHaveBeenCalledWith(expect.objectContaining({ path: `fotos/${UUID}.jpg` }));
    expect(base.ejecutar).toHaveBeenCalledWith('DELETE FROM fotos_locales WHERE url_remota = ?', [vieja]);
  });

  it('en el navegador no guarda ni resuelve nada', async () => {
    const { fotos, archivos } = preparar(false);
    expect(fotos.guardaEnDispositivo).toBe(false);
    await fotos.guardar(MINI);
    expect((await fotos.resolver([MINI])).size).toBe(0);
    expect(archivos.downloadFile).not.toHaveBeenCalled();
  });
});
