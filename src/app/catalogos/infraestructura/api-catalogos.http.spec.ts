import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorSinConexion } from '../../compartido/dominio/error-api';
import { CAMPANIA_LEONISA, CAMPANIA_YANBAL } from '../pruebas/datos-de-prueba';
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

  it('sin respuesta del servidor lanza ErrorSinConexion', async () => {
    const promesa = api.listar();
    controlador.expectOne(`${URL}/catalogos`).error(new ProgressEvent('error'), { status: 0 });
    await expect(promesa).rejects.toBeInstanceOf(ErrorSinConexion);
  });
});

describe('resolverUrlArchivo', () => {
  it('antepone el servidor de la API a la ruta del PDF y respeta las URL absolutas', () => {
    expect(resolverUrlArchivo(URL, '/api/v1/catalogos/abc/archivo')).toBe(
      'http://api.prueba:3100/api/v1/catalogos/abc/archivo',
    );
    expect(resolverUrlArchivo(URL, 'https://cdn.ec/a.pdf')).toBe('https://cdn.ec/a.pdf');
  });
});
