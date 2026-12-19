import {
  esIndicePaginas,
  esInfoPaginas,
  limitarPagina,
  limitarZoom,
  paginaAnterior,
  paginaSiguiente,
  pliego,
  textoContador,
  tituloRevista,
  totalRevista,
} from './revista';

describe('Revista interactiva (D-119, parte C)', () => {
  it('la revista se puede ver solo con las páginas LISTA y un total', () => {
    expect(totalRevista({ estado: 'LISTA', total: 148, url: '/x' })).toBe(148);
    expect(totalRevista({ estado: 'PROCESANDO', total: null, url: '/x' })).toBeNull();
    expect(totalRevista({ estado: 'LISTA', total: null, url: '/x' })).toBeNull();
    expect(totalRevista(null)).toBeNull();
    expect(totalRevista(undefined)).toBeNull();
  });

  it('valida el estado de las páginas y el índice que manda el servidor', () => {
    expect(esInfoPaginas({ estado: 'LISTA', total: 3, url: '/api/v1/catalogos/a/paginas' })).toBe(true);
    expect(esInfoPaginas({ estado: 'RARO', total: 3, url: '/x' })).toBe(false);
    expect(esInfoPaginas({ estado: 'LISTA', total: 0, url: '/x' })).toBe(false);
    const pagina = { numero: 1, url: '/p/1', urlMiniatura: '/p/1?tamanio=miniatura' };
    expect(esIndicePaginas({ estado: 'LISTA', total: 1, paginas: [pagina] })).toBe(true);
    expect(esIndicePaginas({ estado: 'LISTA', total: 1, paginas: [{ ...pagina, numero: 0 }] })).toBe(false);
    expect(esIndicePaginas({ estado: 'LISTA', total: 1 })).toBe(false);
  });

  it('en el celular se ve una página a la vez', () => {
    expect(pliego(5, 10, false)).toEqual([5]);
    expect(paginaSiguiente(5, 10, false)).toBe(6);
    expect(paginaAnterior(5, 10, false)).toBe(4);
    expect(paginaSiguiente(10, 10, false)).toBeNull();
    expect(paginaAnterior(1, 10, false)).toBeNull();
  });

  it('en pantallas anchas se ve como una revista abierta: portada sola y luego de dos en dos', () => {
    expect(pliego(1, 10, true)).toEqual([1]);
    expect(pliego(2, 10, true)).toEqual([2, 3]);
    expect(pliego(3, 10, true)).toEqual([2, 3]);
    expect(pliego(10, 10, true)).toEqual([10]);
    expect(pliego(9, 9, true)).toEqual([8, 9]);
    expect(paginaSiguiente(1, 10, true)).toBe(2);
    expect(paginaSiguiente(2, 10, true)).toBe(4);
    expect(paginaAnterior(4, 10, true)).toBe(2);
    expect(paginaAnterior(2, 10, true)).toBe(1);
    expect(paginaSiguiente(8, 9, true)).toBeNull();
  });

  it('cualquier número se lleva a una página que existe', () => {
    expect(limitarPagina(0, 10)).toBe(1);
    expect(limitarPagina(99, 10)).toBe(10);
    expect(limitarPagina(Number.NaN, 10)).toBe(1);
    expect(limitarPagina(4.7, 10)).toBe(4);
    expect(pliego(50, 10, false)).toEqual([10]);
  });

  it('contador «6 / 148» o «6-7 / 148»', () => {
    expect(textoContador([6], 148)).toBe('6 / 148');
    expect(textoContador([6, 7], 148)).toBe('6-7 / 148');
  });

  it('encabezado con el nombre de «Mi negocio» en mayúsculas', () => {
    expect(tituloRevista('Carina Quintero')).toBe('Catálogos de CARINA QUINTERO');
    expect(tituloRevista('  ')).toBe('Catálogos');
    expect(tituloRevista(null)).toBe('Catálogos');
  });

  it('el zoom queda entre 1x y 4x', () => {
    expect(limitarZoom(0.3)).toBe(1);
    expect(limitarZoom(2.5)).toBe(2.5);
    expect(limitarZoom(9)).toBe(4);
    expect(limitarZoom(Number.NaN)).toBe(1);
  });
});
