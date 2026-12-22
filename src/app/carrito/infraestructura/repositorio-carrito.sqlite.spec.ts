import { vi } from 'vitest';

import {
  BaseDatosLocal,
  ResultadoEjecucion,
  SentenciaSql,
  ValorSql,
} from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { ItemCarrito, ItemGuardado } from '../dominio/carrito';
import { RepositorioCarritoSqlite } from './repositorio-carrito.sqlite';

function crearBase(filas: object[] = []) {
  const ejecutar = vi.fn<(sql: string, parametros?: readonly ValorSql[]) => Promise<ResultadoEjecucion>>(
    async () => ({ cambios: 1, ultimoId: null }),
  );
  const consultar = vi.fn<(sql: string, parametros?: readonly ValorSql[]) => Promise<object[]>>(
    async () => filas,
  );
  const transacciones: SentenciaSql[][] = [];
  const base: BaseDatosLocal = {
    iniciar: async () => undefined,
    ejecutar,
    consultar: consultar as BaseDatosLocal['consultar'],
    ejecutarTransaccion: async (sentencias) => {
      transacciones.push([...sentencias]);
    },
  };
  return { base, ejecutar, consultar, transacciones };
}

const ITEM: ItemCarrito = {
  productoId: 'p1',
  nombre: 'Crema',
  marcaId: 'm1',
  marcaNombre: 'Yanbal',
  precio: Dinero.desdeTexto('12.5'),
  cantidad: 2,
  agregadoEn: '2026-12-05T10:00:00.000Z',
};

const GUARDADO: ItemGuardado = {
  productoId: 'p1',
  nombre: 'Crema',
  marcaId: 'm1',
  marcaNombre: 'Yanbal',
  precio: Dinero.desdeTexto('12.50'),
  guardadoEn: '2026-12-05T10:00:00.000Z',
};

describe('RepositorioCarritoSqlite (migración 004, D-89)', () => {
  it('lista solo el carrito de la cuenta y convierte el precio de texto a dinero exacto', async () => {
    const { base, consultar } = crearBase([
      {
        producto_id: 'p1',
        cantidad: 2,
        precio_al_agregar: '12.50',
        nombre: 'Crema',
        marca_id: 'm1',
        marca_nombre: 'Yanbal',
        agregado_en: '2026-12-05T10:00:00.000Z',
      },
    ]);

    const [item] = await new RepositorioCarritoSqlite(base).listarCarrito('ana');

    expect(consultar.mock.calls[0]?.[0]).toContain('WHERE usuario_id = ?');
    expect(consultar.mock.calls[0]?.[1]).toEqual(['ana']);
    expect(item?.precio.aTexto()).toBe('12.50');
    expect(item?.cantidad).toBe(2);
  });

  it('guardar en el carrito inserta o actualiza solo la cantidad (conserva precio y fecha de alta)', async () => {
    const { base, ejecutar } = crearBase();

    await new RepositorioCarritoSqlite(base).guardarEnCarrito('ana', ITEM, '2026-12-05T11:00:00.000Z');

    const [sql, parametros] = ejecutar.mock.calls[0] ?? [];
    expect(sql).toContain('INSERT INTO carrito_items');
    expect(sql).toContain('ON CONFLICT (usuario_id, producto_id) DO UPDATE SET cantidad = excluded.cantidad');
    expect(sql).not.toContain('precio_al_agregar = excluded');
    expect(parametros).toEqual([
      'ana',
      'p1',
      2,
      '12.50',
      'Crema',
      'm1',
      'Yanbal',
      '2026-12-05T10:00:00.000Z',
      '2026-12-05T11:00:00.000Z',
    ]);
  });

  it('mover entre carrito y guardados usa una sola transacción', async () => {
    const { base, transacciones } = crearBase();
    const repositorio = new RepositorioCarritoSqlite(base);

    await repositorio.moverAGuardados('ana', GUARDADO);
    await repositorio.moverAlCarrito('ana', ITEM, '2026-12-05T11:00:00.000Z');

    expect(transacciones[0]?.map((s) => s.sql.split(' ').slice(0, 3).join(' '))).toEqual([
      'INSERT OR IGNORE',
      'DELETE FROM carrito_items',
    ]);
    expect(transacciones[1]?.[1]?.sql).toContain('DELETE FROM guardados');
  });

  it('D-89: borrarDeCuenta borra carrito y guardados de esa cuenta', async () => {
    const { base, transacciones } = crearBase();

    await new RepositorioCarritoSqlite(base).borrarDeCuenta('ana');

    expect(transacciones[0]).toEqual([
      { sql: 'DELETE FROM carrito_items WHERE usuario_id = ?', parametros: ['ana'] },
      { sql: 'DELETE FROM guardados WHERE usuario_id = ?', parametros: ['ana'] },
      { sql: 'DELETE FROM carrito_encargos WHERE usuario_id = ?', parametros: ['ana'] },
      { sql: 'DELETE FROM metadatos WHERE clave = ?', parametros: ['recordatorio_carrito:ana'] },
    ]);
  });

  it('F5b: guarda un encargo conservando su precio al agregar y lo vuelve a leer con sus dos códigos', async () => {
    const { base, ejecutar } = crearBase([
      {
        clave: 'cat:4683+5104',
        catalogo_id: 'cat',
        marca_id: 'm1',
        marca_nombre: 'Yanbal',
        codigos: '4683+5104',
        nombre: 'Set: Rímel + Delineador',
        precio_al_agregar: '19.50',
        precio_normal: '39.00',
        dos_por_uno: 0,
        cantidad: 2,
        agregado_en: '2026-12-05T10:00:00.000Z',
      },
    ]);
    const repositorio = new RepositorioCarritoSqlite(base);

    const [leido] = await repositorio.listarEncargos('ana');
    expect(leido).toMatchObject({ clave: 'cat:4683+5104', codigos: ['4683', '5104'], cantidad: 2 });
    expect(leido?.precio.aTexto()).toBe('19.50');
    expect(leido?.precioNormal?.aTexto()).toBe('39.00');

    await repositorio.guardarEncargo('ana', leido!, '2026-12-05T11:00:00.000Z');
    const [sql, parametros] = ejecutar.mock.calls[0] ?? [];
    expect(sql).toContain('ON CONFLICT (usuario_id, clave) DO UPDATE SET cantidad = excluded.cantidad');
    expect(parametros).toEqual([
      'ana',
      'cat:4683+5104',
      'cat',
      'm1',
      'Yanbal',
      '4683+5104',
      'Set: Rímel + Delineador',
      '19.50',
      '39.00',
      0,
      2,
      '2026-12-05T10:00:00.000Z',
      '2026-12-05T11:00:00.000Z',
    ]);

    await repositorio.quitarEncargo('ana', 'cat:4683+5104');
    expect(ejecutar.mock.calls[1]).toEqual([
      'DELETE FROM carrito_encargos WHERE usuario_id = ? AND clave = ?',
      ['ana', 'cat:4683+5104'],
    ]);
  });

  it('D-180: lee el último cambio de las dos secciones y guarda «Ahora no» por cuenta', async () => {
    const { base, consultar, ejecutar } = crearBase([{ ultimo: '2026-12-20T10:00:00.000Z' }]);
    const repositorio = new RepositorioCarritoSqlite(base);
    expect(await repositorio.ultimoCambio('ana')).toBe('2026-12-20T10:00:00.000Z');
    expect(consultar.mock.calls[0]?.[0]).toContain('carrito_encargos');
    await repositorio.silenciarRecordatorio('ana', '2026-12-22T10:00:00.000Z');
    expect(ejecutar.mock.calls[0]?.[1]).toEqual(['recordatorio_carrito:ana', '2026-12-22T10:00:00.000Z']);
  });
});
