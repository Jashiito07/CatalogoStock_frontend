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

describe('IndiceEncargoSqlite (migración 006)', () => {
  it('reemplaza todo el índice en una sola transacción, por lotes, y guarda la fecha', async () => {
    const { base, transacciones } = crearBase();
    const codigos = Array.from({ length: 81 }, (_, i) => ({ ...codigosYanbalLocales()[0]!, codigo: String(1000 + i) }));

    await new IndiceEncargoSqlite(base).reemplazar(codigos, '2026-12-06T12:00:00.000Z');

    const [sentencias] = transacciones;
    expect(sentencias?.[0]?.sql).toBe('DELETE FROM codigos_encargo');
    // 81 filas: un lote de 80 y otro de 1 (12 parámetros por fila).
    expect(sentencias?.[1]?.parametros).toHaveLength(80 * 12);
    expect(sentencias?.[2]?.parametros).toHaveLength(12);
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
      },
    ]);

    const [codigo] = await new IndiceEncargoSqlite(base).buscar('m-yanbal', '4683');

    expect(consultar.mock.calls[0]?.[1]).toEqual(['m-yanbal', '4683']);
    expect(codigo?.precio.aTexto()).toBe('19.50');
    expect(codigo?.precioNormal?.aTexto()).toBe('39.00');
    expect(codigo?.dosPorUno).toBe(true);
    expect(codigo?.combinacion).toEqual({ grupo: 'p66-1', parte: 1 });
  });
});
