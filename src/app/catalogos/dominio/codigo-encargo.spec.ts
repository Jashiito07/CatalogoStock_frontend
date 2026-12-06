import {
  esCodigoRemoto,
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
});
