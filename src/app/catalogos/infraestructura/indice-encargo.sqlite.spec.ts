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

describe('IndiceEncargoSqlite (migraciones 006, 008 y 010)', () => {
  it('reemplaza todo el índice en una sola transacción, por lotes, y guarda la fecha', async () => {
    const { base, transacciones } = crearBase();
    const codigos = Array.from({ length: 46 }, (_, i) => ({ ...codigosYanbalLocales()[0]!, codigo: String(1000 + i) }));

    await new IndiceEncargoSqlite(base).reemplazar(codigos, '2026-12-06T12:00:00.000Z');

    const [sentencias] = transacciones;
    expect(sentencias?.[0]?.sql).toBe('DELETE FROM codigos_encargo');
    // 46 filas: un lote de 38 y otro de 8 (26 parámetros por fila: zona, color, recorte, ubicaciones,
    // descripción, botón fijo, muestra y foto, D-187).
    expect(sentencias?.[1]?.parametros).toHaveLength(38 * 26);
    expect(sentencias?.[2]?.parametros).toHaveLength(8 * 26);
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

    // Zona y, al final, color y recorte (REV2) vacíos.
    expect(transacciones[0]?.[1]?.parametros?.slice(-14, -4)).toEqual([10, 93.92, 7.69, 2.54, null, null, null, null, null, null]);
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

  it('REV2: guarda y lee el color del tono y el recorte de la foto; un color dañado queda en null', async () => {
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
      zona_y: 90,
      zona_ancho: 7,
      zona_alto: 2,
      color: '#DAB38B',
      recorte_x: 30,
      recorte_y: 60,
      recorte_ancho: 40,
      recorte_alto: 30,
    };
    const { base, consultar } = crearBase([fila, { ...fila, codigo: '6233', color: 'url(x)', recorte_x: null }]);
    const codigos = await new IndiceEncargoSqlite(base).delCatalogo('cat');
    expect(consultar).toHaveBeenCalled();
    expect(codigos[0]?.color).toBe('#dab38b');
    expect(codigos[0]?.recorte).toEqual({ x: 30, y: 60, ancho: 40, alto: 30 });
    expect(codigos[1]?.color).toBeNull();
    expect(codigos[1]?.recorte).toBeNull();

    const { base: otra, transacciones } = crearBase();
    await new IndiceEncargoSqlite(otra).reemplazar([codigos[0]!], '2026-12-13T00:00:00.000Z');
    expect(transacciones[0]?.[1]?.parametros?.slice(-10, -4)).toEqual(['#dab38b', 30, 60, 40, 30, null]);
  });

  it('D-138: guarda y lee las otras páginas donde aparece; JSON dañado o mal formado queda en []', async () => {
    const ubicaciones = [{ pagina: 7, zona: { x: 80, y: 20, ancho: 10, alto: 3 }, recorte: null }];
    const fila = {
      catalogo_id: 'cat', catalogo_nombre: 'C12', marca_id: 'm', marca_nombre: 'Yanbal', codigo: '2042',
      nombre: 'Cielo', precio: '32.00', precio_normal: null, pagina: 3, dos_por_uno: 0,
      grupo_combinacion: null, parte_combinacion: null, zona_x: null, zona_y: null, zona_ancho: null, zona_alto: null,
      color: null, recorte_x: null, recorte_y: null, recorte_ancho: null, recorte_alto: null,
      ubicaciones: JSON.stringify([...ubicaciones, { pagina: 'x' }]),
    };
    const { base } = crearBase([fila, { ...fila, codigo: '2043', ubicaciones: '{roto' }]);
    const codigos = await new IndiceEncargoSqlite(base).delCatalogo('cat');
    expect(codigos[0]?.ubicaciones).toEqual(ubicaciones);
    expect(codigos[1]?.ubicaciones).toEqual([]);

    const { base: otra, transacciones } = crearBase();
    await new IndiceEncargoSqlite(otra).reemplazar([codigos[0]!], '2026-12-14T00:00:00.000Z');
    expect(transacciones[0]?.[1]?.parametros?.at(-5)).toBe(JSON.stringify(ubicaciones));
  });

  it('D-153: guarda y lee la descripción breve; vacía queda en null', async () => {
    const fila = {
      catalogo_id: 'cat', catalogo_nombre: 'C12', marca_id: 'm', marca_nombre: 'Yanbal', codigo: '2203',
      nombre: 'Pasión', precio: '35.00', precio_normal: null, pagina: 13, dos_por_uno: 0,
      grupo_combinacion: null, parte_combinacion: null, zona_x: null, zona_y: null, zona_ancho: null, zona_alto: null,
      color: null, recorte_x: null, recorte_y: null, recorte_ancho: null, recorte_alto: null, ubicaciones: null,
      descripcion: 'Perfume (Parfum). Cont. 50 ml. Aroma ambarado floral.',
    };
    const { base } = crearBase([fila, { ...fila, codigo: '2204', descripcion: '   ' }]);
    const codigos = await new IndiceEncargoSqlite(base).delCatalogo('cat');
    expect(codigos[0]?.descripcion).toBe('Perfume (Parfum). Cont. 50 ml. Aroma ambarado floral.');
    expect(codigos[1]?.descripcion).toBeNull();

    const { base: otra, transacciones } = crearBase();
    await new IndiceEncargoSqlite(otra).reemplazar([codigos[0]!], '2026-12-17T00:00:00.000Z');
    expect(transacciones[0]?.[1]?.parametros?.at(-4)).toBe('Perfume (Parfum). Cont. 50 ml. Aroma ambarado floral.');
  });

  it('D-167: guarda y lee si el botón está fijo (1) o no (0)', async () => {
    const { base, transacciones } = crearBase();
    const [primero] = codigosYanbalLocales();
    await new IndiceEncargoSqlite(base).reemplazar([{ ...primero!, botonFijo: true }, { ...primero!, codigo: '9', botonFijo: false }], '2026-12-19T12:00:00.000Z');
    const parametros = transacciones[0]?.[1]?.parametros ?? [];
    expect(parametros.at(23)).toBe(1);
    expect(parametros.at(-3)).toBe(0);
  });

  it('D-172: guarda y lee la foto del tono; dañada o sin foto queda en null', async () => {
    const muestra = { x: 81, y: 90.5, ancho: 7.5, alto: 5.4 };
    const { base, transacciones } = crearBase();
    const [primero] = codigosYanbalLocales();
    await new IndiceEncargoSqlite(base).reemplazar([{ ...primero!, muestra }], '2026-12-21T12:00:00.000Z');
    const guardada = transacciones[0]?.[1]?.parametros?.at(-2);
    expect(guardada).toBe(JSON.stringify(muestra));

    const fila = { codigo: '785', nombre: 'Esmalte', precio: '6.00', precio_normal: null, pagina: 51, grupo_combinacion: null };
    const { base: otra } = crearBase([{ ...fila, muestra: guardada }, { ...fila, muestra: '{"x":1}' }, { ...fila, muestra: '{' }]);
    const codigos = await new IndiceEncargoSqlite(otra).delCatalogo('cat');
    expect(codigos.map((c) => c.muestra)).toEqual([muestra, null, null]);
  });

  it('D-187: guarda y lee la foto que subió el Vendedor; una dirección ajena queda en null', async () => {
    const foto = '/api/v1/imagenes/0b7e2a7c-0f0e-4d0a-9b3e-000000000001.webp';
    const { base, transacciones } = crearBase();
    const [primero] = codigosYanbalLocales();
    await new IndiceEncargoSqlite(base).reemplazar([{ ...primero!, foto }], '2026-12-22T12:00:00.000Z');
    expect(transacciones[0]?.[1]?.parametros?.at(-1)).toBe(foto);

    const fila = { codigo: '785', nombre: 'Esmalte', precio: '6.00', precio_normal: null, pagina: 51, grupo_combinacion: null };
    const { base: otra } = crearBase([{ ...fila, foto }, { ...fila, foto: 'https://otro.sitio/x.webp' }, fila]);
    const codigos = await new IndiceEncargoSqlite(otra).delCatalogo('cat');
    expect(codigos.map((c) => c.foto)).toEqual([foto, null, null]);
  });
});
