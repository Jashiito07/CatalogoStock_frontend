import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { CAMPANIA_LEONISA, CAMPANIA_YANBAL, ID_YANBAL, indicePaginas } from '../pruebas/datos-de-prueba';
import { ApiCatalogosHttp, resolverUrlArchivo } from './api-catalogos.http';

const URL = 'http://api.prueba:3100/api/v1';

describe('ApiCatalogosHttp (docs/contrato-api/catalogos.md)', () => {
  let api: ApiCatalogosHttp;
  let controlador: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: URL_API, useValue: URL }],
    });
    api = TestBed.inject(ApiCatalogosHttp);
    controlador = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controlador.verify());

  it('GET /catalogos devuelve los catálogos del contrato', async () => {
    const promesa = api.listar();
    const peticion = controlador.expectOne(`${URL}/catalogos`);
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ elementos: [CAMPANIA_YANBAL, CAMPANIA_LEONISA] });

    expect(await promesa).toEqual([CAMPANIA_YANBAL, CAMPANIA_LEONISA]);
  });

  it('un catálogo mal formado responde ERROR_INTERNO', async () => {
    const promesa = api.listar();
    controlador
      .expectOne(`${URL}/catalogos`)
      .flush({ elementos: [{ ...CAMPANIA_YANBAL, id: '../x' }] });
    await expect(promesa).rejects.toMatchObject({ codigo: 'ERROR_INTERNO' });
  });

  it('D-119: un servidor anterior sin `paginas` deja la revista en null', async () => {
    const anterior: Record<string, unknown> = { ...CAMPANIA_YANBAL };
    delete anterior['paginas'];
    const promesa = api.listar();
    controlador.expectOne(`${URL}/catalogos`).flush({ elementos: [anterior] });
    expect((await promesa)[0].paginas).toBeNull();
  });

  it('D-119: GET /catalogos/{id}/paginas devuelve el índice; uno mal formado → ERROR_INTERNO', async () => {
    const indice = indicePaginas(ID_YANBAL, 2);
    const promesa = api.listarPaginas(ID_YANBAL);
    controlador.expectOne(`${URL}/catalogos/${ID_YANBAL}/paginas`).flush(indice);
    expect(await promesa).toEqual(indice);

    const mala = api.listarPaginas(ID_YANBAL);
    controlador.expectOne(`${URL}/catalogos/${ID_YANBAL}/paginas`).flush({ estado: 'LISTA', total: 1 });
    await expect(mala).rejects.toMatchObject({ codigo: 'ERROR_INTERNO' });
  });

  it('D-119: la imagen de una página se pide como blob al mismo servidor; otro servidor se rechaza sin pedir', async () => {
    const promesa = api.imagenPagina(`/api/v1/catalogos/${ID_YANBAL}/paginas/1?tamanio=miniatura`);
    const peticion = controlador.expectOne(`http://api.prueba:3100/api/v1/catalogos/${ID_YANBAL}/paginas/1?tamanio=miniatura`);
    expect(peticion.request.responseType).toBe('blob');
    peticion.flush(new Blob(['webp'], { type: 'image/webp' }));
    expect((await promesa).type).toBe('image/webp');

    await expect(api.imagenPagina('https://otro.host/paginas/1')).rejects.toMatchObject({ codigo: 'ERROR_INTERNO' });
  });

  it('sin respuesta del servidor lanza ErrorSinConexion', async () => {
    const promesa = api.listar();
    controlador.expectOne(`${URL}/catalogos`).error(new ProgressEvent('error'), { status: 0 });
    await expect(promesa).rejects.toBeInstanceOf(ErrorSinConexion);
  });
});

describe('resolverUrlArchivo', () => {
  it('antepone el servidor de la API a la ruta del PDF', () => {
    expect(resolverUrlArchivo(URL, '/api/v1/catalogos/abc/archivo')).toBe(
      'http://api.prueba:3100/api/v1/catalogos/abc/archivo',
    );
    expect(resolverUrlArchivo(URL, 'api/v1/catalogos/abc/archivo')).toBe(
      'http://api.prueba:3100/api/v1/catalogos/abc/archivo',
    );
  });

  it('acepta una URL absoluta del mismo servidor que la API', () => {
    expect(resolverUrlArchivo(URL, 'http://api.prueba:3100/api/v1/catalogos/abc/archivo')).toBe(
      'http://api.prueba:3100/api/v1/catalogos/abc/archivo',
    );
  });

  it.each([
    'https://cdn.ec/a.pdf',
    '//otro.host/a.pdf',
    'http://api.prueba:3200/api/v1/catalogos/abc/archivo',
    'https://api.prueba:3100/api/v1/catalogos/abc/archivo',
  ])('S-14: rechaza %s para que el token no salga hacia otro servidor', (ruta) => {
    expect(() => resolverUrlArchivo(URL, ruta)).toThrow(ErrorApi);
  });
});
