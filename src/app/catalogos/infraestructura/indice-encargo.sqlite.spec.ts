import { vi } from 'vitest';

import {
  BaseDatosLocal,
  ResultadoEjecucion,
  SentenciaSql,
  ValorSql,
} from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { codigosYanbalLocales } from '../pruebas/datos-de-prueba';
import { CLAVE_ACTUALIZADO, IndiceEncargoSqlite } from './indice-encargo.sqlite';

function crearBase(filas: object[] = []) {
  const consultar = vi.fn<(sql: string, parametros?: readonly ValorSql[]) => Promise<object[]>>(async () => filas);
  const transacciones: SentenciaSql[][] = [];
  const base: BaseDatosLocal = {
    iniciar: async () => undefined,
    ejecutar: vi.fn(async (): Promise<ResultadoEjecucion> => ({ cambios: 1, ultimoId: null })),
    consultar: consultar as BaseDatosLocal['consultar'],
    ejecutarTransaccion: async (sentencias) => {
      transacciones.push([...sentencias]);
    },
  };
  return { base, consultar, transacciones };
}

describe('IndiceEncargoSqlite (migraciones 006 y 008)', () => {
  it('reemplaza todo el índice en una sola transacción, por lotes, y guarda la fecha', async () => {
    const { base, transacciones } = crearBase();
    const codigos = Array.from({ length: 61 }, (_, i) => ({ ...codigosYanbalLocales()[0]!, codigo: String(1000 + i) }));

    await new IndiceEncargoSqlite(base).reemplazar(codigos, '2026-12-06T12:00:00.000Z');

    const [sentencias] = transacciones;
    expect(sentencias?.[0]?.sql).toBe('DELETE FROM codigos_encargo');
    // 61 filas: un lote de 60 y otro de 1 (16 parámetros por fila, con la zona de D-119).
    expect(sentencias?.[1]?.parametros).toHaveLength(60 * 16);
    expect(sentencias?.[2]?.parametros).toHaveLength(16);
    expect(sentencias?.[3]?.parametros).toEqual([CLAVE_ACTUALIZADO, '2026-12-06T12:00:00.000Z']);
  });

  it('convierte las filas en códigos con dinero exacto, 2 X 1 y SET de combinación', async () => {
    const { base, consultar } = crearBase([
      {
        catalogo_id: 'cat',
        catalogo_nombre: 'Campaña 12',
        marca_id: 'm-yanbal',
        marca_nombre: 'Yanbal',
        codigo: '4683',
        nombre: 'Rímel',
        precio: '19.50',
        precio_normal: '39.00',
        pagina: 66,
        dos_por_uno: 1,
        grupo_combinacion: 'p66-1',
        parte_combinacion: 1,
        zona_x: null,
        zona_y: null,
        zona_ancho: null,
        zona_alto: null,
      },
    ]);

    const [codigo] = await new IndiceEncargoSqlite(base).buscar('m-yanbal', '4683');

    expect(consultar.mock.calls[0]?.[1]).toEqual(['m-yanbal', '4683']);
    expect(codigo?.precio.aTexto()).toBe('19.50');
    expect(codigo?.precioNormal?.aTexto()).toBe('39.00');
    expect(codigo?.dosPorUno).toBe(true);
    expect(codigo?.combinacion).toEqual({ grupo: 'p66-1', parte: 1 });
  });

  it('D-119: guarda la zona de cada código y la lee de vuelta (sin zona, sin botón)', async () => {
    const { base, transacciones } = crearBase();
    const [conZona] = codigosYanbalLocales();
    const zona = { x: 10, y: 93.92, ancho: 7.69, alto: 2.54 };

    await new IndiceEncargoSqlite(base).reemplazar([{ ...conZona!, zona }], '2026-12-12T00:00:00.000Z');

    expect(transacciones[0]?.[1]?.parametros?.slice(-4)).toEqual([10, 93.92, 7.69, 2.54]);
  });

  it('D-119: lee la zona de la fila; si falta o está fuera de la página, queda en null', async () => {
    const fila = {
      catalogo_id: 'cat',
      catalogo_nombre: 'Campaña 12',
      marca_id: 'm-yanbal',
      marca_nombre: 'Yanbal',
      codigo: '6232',
      nombre: 'Base en Polvo – Tono 1',
      precio: '19.50',
      precio_normal: '39.00',
      pagina: 61,
      dos_por_uno: 0,
      grupo_combinacion: null,
      parte_combinacion: null,
      zona_x: 10,
      zona_y: 93.92,
      zona_ancho: 7.69,
      zona_alto: 2.54,
    };
    const { base, consultar } = crearBase([fila, { ...fila, codigo: '6233', zona_y: 99, zona_alto: 5 }]);

    const codigos = await new IndiceEncargoSqlite(base).delCatalogo('cat');

    expect(consultar.mock.calls[0]?.[1]).toEqual(['cat']);
    expect(codigos[0]?.zona).toEqual({ x: 10, y: 93.92, ancho: 7.69, alto: 2.54 });
    expect(codigos[1]?.zona).toBeNull();
  });
});
