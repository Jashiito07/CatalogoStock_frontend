import { vi } from 'vitest';

import {
  BaseDatosLocal,
  ResultadoEjecucion,
  SentenciaSql,
  ValorSql,
} from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { SIN_FILTROS } from '../dominio/consulta';
import { AVON, producto, YANBAL } from '../pruebas/datos-de-prueba';
import { CatalogoLocalSqlite, CLAVE_ACTUALIZADO_EN } from './catalogo-local.sqlite';

function crearBase(respuestas: object[][] = []) {
  const transacciones: SentenciaSql[][] = [];
  const consultas: { sql: string; parametros: readonly ValorSql[] }[] = [];
  const base: BaseDatosLocal = {
    iniciar: async () => undefined,
    ejecutar: vi.fn(async (): Promise<ResultadoEjecucion> => ({ cambios: 1, ultimoId: null })),
    consultar: (async (sql: string, parametros: readonly ValorSql[] = []) => {
      consultas.push({ sql, parametros });
      return respuestas.shift() ?? [];
    }) as BaseDatosLocal['consultar'],
    ejecutarTransaccion: async (sentencias) => {
      transacciones.push([...sentencias]);
    },
  };
  return { base, transacciones, consultas };
}

const FILA_YANBAL = {
  marca_id: YANBAL.id,
  marca_nombre: YANBAL.nombre,
  marca_color: YANBAL.color,
  marca_color_acento: null,
  marca_texto_sobre_color: YANBAL.textoSobreColor,
  marca_texto_sobre_acento: null,
};

describe('CatalogoLocalSqlite (migración 003, D-79)', () => {
  it('reemplazar borra y vuelve a insertar todo en una sola transacción, con el precio en texto', async () => {
    const { base, transacciones } = crearBase();
    const crema = producto('p1', 'Crema Ésika', '12.50', { urlImagen: 'http://api/a.jpg' });

    await new CatalogoLocalSqlite(base).reemplazar({
      marcas: [YANBAL, AVON],
      productos: [crema],
      actualizadoEn: '2026-12-03T15:00:00.000Z',
    });

    expect(transacciones).toHaveLength(1);
    const [lote] = transacciones;
    expect(lote?.[0]?.sql).toBe('DELETE FROM productos_locales');
    expect(lote?.[1]?.sql).toBe('DELETE FROM marcas_locales');
    expect(lote?.filter((s) => s.sql.startsWith('INSERT INTO marcas_locales'))).toHaveLength(2);
    const filaProducto = lote?.find((s) => s.sql.includes('INTO productos_locales'));
    expect(filaProducto?.parametros?.slice(0, 8)).toEqual([
      'p1', 0, 'Crema Ésika', 'crema esika', YANBAL.id, '12.50', '', 'DISPONIBLE',
    ]);
    expect(JSON.parse(String(filaProducto?.parametros?.[8]))[0]).toMatchObject({
      url: 'http://api/a.jpg',
      urlMiniatura: 'http://api/a-m.jpg',
      principal: true,
    });
    expect(lote?.at(-1)?.parametros).toEqual([CLAVE_ACTUALIZADO_EN, '2026-12-03T15:00:00.000Z']);
  });

  it('buscar filtra por marca y por clave sin tildes (LIKE escapado) y pagina', async () => {
    const { base, consultas } = crearBase([
      [{ total: 21 }],
      [{ id: 'p1', nombre: 'Crema', precio: '12.50', descripcion: '', disponibilidad: 'DISPONIBLE', imagenes: '[]', ...FILA_YANBAL }],
    ]);

    const pagina = await new CatalogoLocalSqlite(base).buscar({
      ...SIN_FILTROS,
      marcaId: YANBAL.id,
      busqueda: 'CRÉMA 50%',
      pagina: 2,
      tamanio: 20,
    });

    expect(consultas[0]?.sql).toContain("p.marca_id = ? AND p.busqueda LIKE ? ESCAPE '\\'");
    expect(consultas[0]?.parametros).toEqual([YANBAL.id, '%crema 50\\%%']);
    expect(consultas[1]?.parametros.slice(-2)).toEqual([20, 20]);
    expect(pagina.total).toBe(21);
    expect(pagina.elementos[0]?.precio.aTexto()).toBe('12.50');
    expect(pagina.elementos[0]?.marca.nombre).toBe('Yanbal');
  });

  it('una lista de imágenes dañada se lee como vacía', async () => {
    const { base } = crearBase([
      [{ id: 'p1', nombre: 'Crema', precio: '1.00', descripcion: '', disponibilidad: 'X', imagenes: '{roto', ...FILA_YANBAL }],
    ]);
    const [leido] = await new CatalogoLocalSqlite(base).listarTodos();
    expect(leido?.imagenes).toEqual([]);
    expect(leido?.disponibilidad).toBe('DISPONIBLE');
  });

  it('actualizadoEn lee la fecha de metadatos; null si nunca se descargó', async () => {
    const { base } = crearBase([[{ valor: '2026-12-03T15:00:00.000Z' }], []]);
    const repositorio = new CatalogoLocalSqlite(base);
    expect(await repositorio.actualizadoEn()).toBe('2026-12-03T15:00:00.000Z');
    expect(await repositorio.actualizadoEn()).toBeNull();
  });

  it('listarMarcas convierte las filas en marcas activas ordenadas', async () => {
    const { base, consultas } = crearBase([
      [{ id: 'm1', nombre: 'Yanbal', color: '#FC5823', color_acento: null, texto_sobre_color: '#1E293B', texto_sobre_acento: null, orden: 0 }],
    ]);
    const [marca] = await new CatalogoLocalSqlite(base).listarMarcas();
    expect(consultas[0]?.sql).toContain('ORDER BY orden');
    expect(marca).toMatchObject({ id: 'm1', activa: true, orden: 0, colorAcento: null });
  });
});
