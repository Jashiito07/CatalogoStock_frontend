import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/compartido.providers';
import { ApiTiendaHttp } from './api-tienda.http';

const URL = 'http://api.prueba:3100/api/v1';

describe('ApiTiendaHttp (GET /tienda, D-119)', () => {
  let api: ApiTiendaHttp;
  let controlador: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: URL_API, useValue: URL }],
    });
    api = TestBed.inject(ApiTiendaHttp);
    controlador = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controlador.verify());

  it('devuelve el nombre comercial de «Mi negocio»', async () => {
    const promesa = api.nombreComercial();
    controlador.expectOne(`${URL}/tienda`).flush({
      nombreComercial: '  Carina Quintero ',
      ciudad: 'Calceta',
      provincia: 'Manabí',
      pais: 'Ecuador',
      whatsapp: '+593990000000',
    });
    expect(await promesa).toBe('Carina Quintero');
  });

  it('F9: devuelve el WhatsApp de la vendedora solo si es un número E.164 de Ecuador', async () => {
    const bueno = api.whatsapp();
    controlador.expectOne(`${URL}/tienda`).flush({ nombreComercial: 'Carina', whatsapp: '+593990000000' });
    expect(await bueno).toBe('+593990000000');
    const malo = api.whatsapp();
    controlador.expectOne(`${URL}/tienda`).flush({ nombreComercial: 'Carina', whatsapp: 'javascript:x' });
    expect(await malo).toBeNull();
  });

  it('sin tienda configurada (404) devuelve null; otro error se lanza', async () => {
    const sinTienda = api.nombreComercial();
    controlador
      .expectOne(`${URL}/tienda`)
      .flush({ codigo: 'TIENDA_NO_CONFIGURADA', mensaje: 'x' }, { status: 404, statusText: 'Not Found' });
    expect(await sinTienda).toBeNull();

    const caido = api.nombreComercial();
    controlador
      .expectOne(`${URL}/tienda`)
      .flush({ codigo: 'ERROR_INTERNO', mensaje: 'x' }, { status: 500, statusText: 'Error' });
    await expect(caido).rejects.toMatchObject({ estado: 500 });
  });
});
