import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/compartido.providers';
import { ConsultaDisponibilidadHttp } from './consulta-disponibilidad.http';

const URL = 'http://api.test/api/v1';

describe('ConsultaDisponibilidadHttp (GET /inventario/disponibilidad, D-88)', () => {
  let api: ConsultaDisponibilidadHttp;
  let controlador: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: URL_API, useValue: URL }],
    });
    api = TestBed.inject(ConsultaDisponibilidadHttp);
    controlador = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controlador.verify());

  it('envía los ids separados por coma y lee estado y fecha; un estado desconocido es NO_DISPONIBLE', async () => {
    const promesa = api.consultar(['a', 'b', 'c']);

    const solicitud = controlador.expectOne((r) => r.url === `${URL}/inventario/disponibilidad`);
    expect(solicitud.request.method).toBe('GET');
    expect(solicitud.request.params.get('ids')).toBe('a,b,c');
    solicitud.flush({
      elementos: [
        { id: 'a', disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' },
        { id: 'b', disponibilidad: 'AGOTADO', fechaReposicion: null },
        { id: 'c', disponibilidad: 'OTRA_COSA', fechaReposicion: 5 },
      ],
    });

    const estados = await promesa;
    expect(estados.get('a')).toEqual({ disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' });
    expect(estados.get('b')).toEqual({ disponibilidad: 'AGOTADO', fechaReposicion: null });
    expect(estados.get('c')).toEqual({ disponibilidad: 'NO_DISPONIBLE', fechaReposicion: null });
  });

  it('parte en lotes de 100 ids (límite del contrato)', async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `id-${i}`);
    const promesa = api.consultar(ids);

    const primera = controlador.expectOne((r) => r.params.get('ids')?.startsWith('id-0,') ?? false);
    expect(primera.request.params.get('ids')?.split(',')).toHaveLength(100);
    primera.flush({ elementos: [] });
    await Promise.resolve();
    await new Promise((resolver) => setTimeout(resolver, 0));
    const segunda = controlador.expectOne((r) => r.params.get('ids')?.startsWith('id-100,') ?? false);
    expect(segunda.request.params.get('ids')?.split(',')).toHaveLength(50);
    segunda.flush({ elementos: [] });

    expect((await promesa).size).toBe(0);
  });
});
