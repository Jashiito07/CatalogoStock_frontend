import {
  descripcionValida,
  aCodigoEncargo,
  esCodigoRemoto,
  esZonaCodigo,
  normalizarCodigoEncargo,
  partesDelSet,
} from './codigo-encargo';

describe('Código por encargo (F5b: D-91, D-103, D-109, D-111)', () => {
  it('normaliza como el servidor: sin espacios y en mayúsculas; rechaza símbolos', () => {
    expect(normalizarCodigoEncargo(' 20 37 ')).toBe('2037');
    expect(normalizarCodigoEncargo('ab12')).toBe('AB12');
    expect(normalizarCodigoEncargo('CÓD. 2037')).toBeNull();
    expect(normalizarCodigoEncargo('')).toBeNull();
    expect(normalizarCodigoEncargo('1'.repeat(21))).toBeNull();
  });

  it('D-103: separa lo que incluye un set; un producto normal no tiene partes', () => {
    expect(partesDelSet('Set: Ccori Parfum 50 ml + Loción Perfumada 200 ml')).toEqual([
      'Ccori Parfum 50 ml',
      'Loción Perfumada 200 ml',
    ]);
    expect(partesDelSet('Apple Batido + Colonia')).toEqual([]);
  });

  it('valida lo que llega del servidor antes de guardarlo', () => {
    const valido = {
      codigo: '4683',
      nombre: 'Rímel',
      precio: '19.50',
      precioNormal: '39.00',
      pagina: 66,
      dosPorUno: false,
      combinacion: { grupo: 'p66-1', parte: 1 },
    };
    expect(esCodigoRemoto(valido)).toBe(true);
    expect(esCodigoRemoto({ ...valido, combinacion: null, dosPorUno: true })).toBe(true);
    expect(esCodigoRemoto({ ...valido, precio: '0.00' })).toBe(false);
    expect(esCodigoRemoto({ ...valido, precio: 19.5 })).toBe(false);
    expect(esCodigoRemoto({ ...valido, codigo: 'cód 1' })).toBe(false);
    expect(esCodigoRemoto({ ...valido, combinacion: { grupo: 'p66-1', parte: 3 } })).toBe(false);
    expect(esCodigoRemoto({ ...valido, dosPorUno: undefined })).toBe(false);
  });

  describe('zona del código en la página (D-119)', () => {
    const remoto = {
      codigo: '6232',
      nombre: 'Base en Polvo – Tono 1',
      precio: '19.50',
      precioNormal: '39.00',
      pagina: 61,
      dosPorUno: false,
      combinacion: null,
    };
    const catalogo = { id: 'cat', nombre: 'Campaña 12', marcaId: 'm', marcaNombre: 'Yanbal' };

    it('acepta una zona dentro de la página y con tamaño', () => {
      expect(esZonaCodigo({ x: 10, y: 93.92, ancho: 7.69, alto: 2.54 })).toBe(true);
      expect(esZonaCodigo({ x: 0, y: 0, ancho: 100, alto: 100 })).toBe(true);
    });

    it('rechaza zonas fuera de la página, sin tamaño o con datos que no son números', () => {
      expect(esZonaCodigo({ x: 95, y: 10, ancho: 10, alto: 2 })).toBe(false);
      expect(esZonaCodigo({ x: 10, y: 10, ancho: 0, alto: 2 })).toBe(false);
      expect(esZonaCodigo({ x: -1, y: 10, ancho: 5, alto: 2 })).toBe(false);
      expect(esZonaCodigo({ x: '10', y: 10, ancho: 5, alto: 2 })).toBe(false);
      expect(esZonaCodigo(null)).toBe(false);
    });

    it('guarda la zona válida; si falta o está dañada, el código queda sin zona pero se puede pedir', () => {
      const zona = { x: 10, y: 93.92, ancho: 7.69, alto: 2.54 };
      expect(aCodigoEncargo({ ...remoto, zona }, catalogo).zona).toEqual(zona);
      expect(aCodigoEncargo(remoto, catalogo).zona).toBeNull();
      expect(aCodigoEncargo({ ...remoto, zona: null }, catalogo).zona).toBeNull();
      const danada = { ...remoto, zona: { x: 'a' } } as unknown as typeof remoto;
      expect(esCodigoRemoto(danada)).toBe(true);
      expect(aCodigoEncargo(danada, catalogo).zona).toBeNull();
    });
  });
});

describe('D-153: descripción breve del producto', () => {
  it('acepta texto, une espacios, corta a 300 y descarta lo demás', () => {
    expect(descripcionValida('  Perfume   (Parfum).  Cont. 50 ml. ')).toBe('Perfume (Parfum). Cont. 50 ml.');
    expect(descripcionValida('')).toBeNull();
    expect(descripcionValida(null)).toBeNull();
    expect(descripcionValida(42)).toBeNull();
    expect([...(descripcionValida('a'.repeat(400)) ?? '')].length).toBe(300);
  });
});
