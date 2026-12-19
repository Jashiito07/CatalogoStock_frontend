import { vi } from 'vitest';

import {
  BaseDatosLocal,
  ResultadoEjecucion,
  ValorSql,
} from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { CAMPANIA_LEONISA, CAMPANIA_YANBAL, descargado, revistaDescargada } from '../pruebas/datos-de-prueba';
import { RepositorioCatalogosSqlite } from './repositorio-catalogos.sqlite';

/** Base falsa que registra las sentencias y devuelve las filas indicadas. */
function crearBase(filas: object[] = []) {
  const ejecutar = vi.fn<(sql: string, parametros?: readonly ValorSql[]) => Promise<ResultadoEjecucion>>(
    async () => ({ cambios: 1, ultimoId: null }),
  );
  const consultar = vi.fn<(sql: string) => Promise<object[]>>(async () => filas);
  const base: BaseDatosLocal = {
    iniciar: async () => undefined,
    ejecutar,
    consultar: consultar as BaseDatosLocal['consultar'],
    ejecutarTransaccion: async () => undefined,
  };
  return { base, ejecutar, consultar };
}

describe('RepositorioCatalogosSqlite (tabla catalogos_descargados, P-033)', () => {
  it('guardar inserta o reemplaza la ficha con todas sus columnas', async () => {
    const { base, ejecutar } = crearBase();
    const ficha = descargado(CAMPANIA_YANBAL);

    await new RepositorioCatalogosSqlite(base).guardar(ficha);

    const [sql, parametros] = ejecutar.mock.calls[0] ?? [];
    expect(sql).toContain('INSERT OR REPLACE INTO catalogos_descargados');
    expect(parametros).toEqual([
      ficha.id,
      'Campaña 12 · 2026',
      'Yanbal',
      '#FC5823',
      '#1E293B',
      CAMPANIA_YANBAL.tamanioBytes,
      ficha.creadoEn,
      `catalogos/${ficha.id}.pdf`,
      ficha.descargadoEn,
      null,
    ]);
  });

  it('D-119, parte E: guarda y lee las páginas de una revista guardada (migración 009)', async () => {
    const ficha = revistaDescargada(CAMPANIA_YANBAL, 148);
    const { base, ejecutar } = crearBase();
    await new RepositorioCatalogosSqlite(base).guardar(ficha);
    const parametros = ejecutar.mock.calls[0]?.[1] as unknown[];
    expect(parametros.at(-1)).toBe(148);
    expect(parametros.at(-3)).toBe(`catalogos/revistas/${ficha.id}`);

    const fila = (paginas: unknown) => ({
      id: ficha.id,
      nombre: ficha.nombre,
      marca_nombre: 'Yanbal',
      marca_color: '#FC5823',
      marca_texto_sobre_color: '#1E293B',
      tamanio_bytes: ficha.tamanioBytes,
      creado_en: ficha.creadoEn,
      ruta_local: ficha.rutaLocal,
      descargado_en: ficha.descargadoEn,
      paginas,
    });
    const leida = crearBase([fila(148), fila(null), fila(-2)]);
    const lista = await new RepositorioCatalogosSqlite(leida.base).listar();
    expect(lista.map((f) => f.paginas)).toEqual([148, null, null]);
  });

  it('listar convierte las filas en fichas, ordenadas por marca y fecha', async () => {
    const ficha = descargado(CAMPANIA_LEONISA);
    const { base, consultar } = crearBase([
      {
        id: ficha.id,
        nombre: ficha.nombre,
        marca_nombre: 'Leonisa',
        marca_color: '#222221',
        marca_texto_sobre_color: '#FFFFFF',
        tamanio_bytes: ficha.tamanioBytes,
        creado_en: ficha.creadoEn,
        ruta_local: ficha.rutaLocal,
        descargado_en: ficha.descargadoEn,
      },
    ]);

    const lista = await new RepositorioCatalogosSqlite(base).listar();

    expect(consultar.mock.calls[0]?.[0]).toContain('ORDER BY marca_nombre COLLATE NOCASE, creado_en DESC');
    expect(lista).toEqual([ficha]);
  });

  it('borrar elimina por id', async () => {
    const { base, ejecutar } = crearBase();

    await new RepositorioCatalogosSqlite(base).borrar(CAMPANIA_YANBAL.id);

    expect(ejecutar).toHaveBeenCalledWith('DELETE FROM catalogos_descargados WHERE id = ?', [
      CAMPANIA_YANBAL.id,
    ]);
  });
});
