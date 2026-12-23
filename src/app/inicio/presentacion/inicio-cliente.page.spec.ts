import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Mocked, vi } from 'vitest';

import { RecordatorioCarrito } from '../../carrito/presentacion/recordatorio-carrito';
import { recordatorioFalso } from '../../carrito/pruebas/dobles';
import { GestionCatalogos } from '../../catalogos/aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { ApiCatalogos } from '../../catalogos/aplicacion/puertos/api-catalogos.puerto';
import { API_CATALOGOS } from '../../catalogos/catalogos.providers';
import { CatalogoDescargado } from '../../catalogos/dominio/catalogo';
import { CodigoRemoto } from '../../catalogos/dominio/codigo-encargo';
import { INTERVALO_PORTADA_MS } from '../../catalogos/presentacion/portada/portada-viva.component';
import {
  catalogo,
  codigoRemoto,
  crearApiCatalogosFalsa,
  crearArchivosFalsos,
  ID_LEONISA,
  ID_YANBAL,
  IndiceEncargoEnMemoria,
  indicePaginas,
  RepositorioCatalogosEnMemoria,
  revistaDescargada,
} from '../../catalogos/pruebas/datos-de-prueba';
import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { proveerFidelidadFalsa } from '../../fidelidad/pruebas/dobles';
import { ConsultarProductos } from '../../productos/aplicacion/casos-uso/consultar-productos.caso-uso';
import { pagina, producto } from '../../productos/pruebas/datos-de-prueba';
import { crearEstadoCatalogoLocalFalso } from '../../productos/pruebas/estado-catalogo-local-falso';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_DE_PRUEBA } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { InicioClientePage } from './inicio-cliente.page';

const LISTA = { estado: 'LISTA' as const, total: 9, url: '/api/v1/x' };
const YANBAL = catalogo(ID_YANBAL, 'Campaña 13', { paginas: LISTA });
const LEONISA = catalogo(ID_LEONISA, 'Colección 5', { marca: 'leonisa', paginas: LISTA });

const oferta = (n: number, extra: Partial<CodigoRemoto> = {}) =>
  codigoRemoto(`${n}`, `Perfume ${n}`, '20.00', {
    precioNormal: '40.00',
    pagina: n,
    zona: { x: 10, y: 80, ancho: 20, alto: 4 },
    recorte: { x: 10, y: 20, ancho: 40, alto: 40 },
    ...extra,
  });

// El primer test compila los componentes de PrimeNG: con la máquina cargada supera los 5 s.
describe('InicioClientePage: Portada viva (D-188, DEC-138)', { timeout: 30000 }, () => {
  let conectividad: ConectividadFalsa;
  let api: Mocked<ApiCatalogos>;
  let guardadas: CatalogoDescargado[];
  let total: number;
  let fixture: ComponentFixture<InicioClientePage>;
  let elemento: HTMLElement;

  async function refrescar(): Promise<void> {
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 0));
      fixture.detectChanges();
    }
  }

  async function abrir(): Promise<void> {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_DE_PRUEBA));
    await gestor.restaurar();
    const archivos = crearArchivosFalsos();
    archivos.urlPaginaGuardada.mockImplementation(async (_ruta, n) => `file:///guardada/${n}.webp`);
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        provideRouter([]),
        { provide: RecordatorioCarrito, useValue: recordatorioFalso() },
        proveerFidelidadFalsa(),
        { provide: GestorSesion, useValue: gestor },
        { provide: CONECTIVIDAD, useValue: conectividad },
        {
          provide: ConsultarProductos,
          useValue: { ejecutar: async () => pagina([producto('p1', 'Crema', '1.00')], total) },
        },
        crearEstadoCatalogoLocalFalso().proveedor,
        { provide: API_CATALOGOS, useValue: api },
        {
          provide: GestionCatalogos,
          useValue: new GestionCatalogos(api, new RepositorioCatalogosEnMemoria(guardadas), archivos, conectividad),
        },
        { provide: IndiceEncargo, useValue: new IndiceEncargo(api, new IndiceEncargoEnMemoria(), conectividad) },
      ],
    });
    fixture = TestBed.createComponent(InicioClientePage);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await refrescar();
  }

  const textos = (selector: string) =>
    Array.from(elemento.querySelectorAll(selector)).map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
  const enlaces = (selector: string) =>
    Array.from(elemento.querySelectorAll(selector)).map((e) => e.getAttribute('href'));

  beforeEach(() => {
    // jsdom no trae los observadores que usan el carrusel de PrimeNG y las tarjetas.
    class ObservadorFalso {
      constructor(private readonly aviso: (e: unknown[]) => void) {}
      observe(target: Element): void {
        if (target.matches('li')) this.aviso([{ isIntersecting: true, target }]);
      }
      readonly unobserve = () => undefined;
      readonly disconnect = () => undefined;
    }
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    vi.stubGlobal('IntersectionObserver', ObservadorFalso);
    Element.prototype.scrollTo ??= () => undefined;
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:pagina-${++n}`);
    URL.revokeObjectURL = vi.fn();
    conectividad = new ConectividadFalsa(true);
    guardadas = [];
    total = 5;
    api = crearApiCatalogosFalsa([YANBAL, LEONISA], {
      [ID_YANBAL]: Array.from({ length: 12 }, (_, i) => oferta(i + 1)),
      [ID_LEONISA]: [oferta(13), oferta(14)],
    });
    api.listarPaginas.mockImplementation(async (id) => indicePaginas(id, 14));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('saluda y muestra la tapa de cada revista con sus ofertas; el botón abre esa página', async () => {
    await abrir();
    expect(elemento.querySelector('h1')?.textContent).toContain('Hola, María');
    expect(textos('[data-prueba="lamina-revista"] h2')).toEqual(['Campaña 13', 'Colección 5']);
    expect(enlaces('[data-prueba="lamina-revista"] a')).toEqual([
      `/catalogos/${ID_YANBAL}/revista`,
      `/catalogos/${ID_LEONISA}/revista`,
    ]);
    const conOferta = elemento.querySelector('[data-prueba="lamina-oferta"]');
    expect(conOferta?.textContent).toContain('50 % dscto.');
    expect(conOferta?.textContent).toContain('Verlo por $20.00');
    expect(conOferta?.querySelector('a')?.getAttribute('href')).toMatch(/\/revista\?pagina=\d+$/);
  });

  it('debajo van las ofertas de la campaña, sin repetir las de la portada', async () => {
    await abrir();
    const portada = textos('[data-prueba="lamina-oferta"] h2');
    const lista = textos('.oferta__nombre');
    expect(portada).toHaveLength(8);
    expect(lista).toHaveLength(6);
    expect(lista.some((n) => portada.includes(n))).toBe(false);
    expect(elemento.querySelector('.oferta')?.textContent).toContain('$40.00');
  });

  it('D-199: la portada pasa 10 fotos: la tapa de cada revista y el resto ofertas', async () => {
    await abrir();
    expect(elemento.querySelectorAll('.lamina')).toHaveLength(10);
    expect(elemento.querySelectorAll('.portada__puntos button')).toHaveLength(10);
    expect(textos('[data-prueba="lamina-revista"] h2')).toHaveLength(2);
  });

  it('DEC-140: de Leonisa la portada solo lleva la tapa; sus ofertas van en la fila', async () => {
    await abrir();
    const destinos = enlaces('[data-prueba="lamina-oferta"] a');
    expect(destinos).toHaveLength(8);
    expect(destinos.every((d) => d?.includes(ID_YANBAL))).toBe(true);
    expect(textos('[data-prueba="lamina-revista"] h2')).toContain('Colección 5');
    expect(textos('.oferta__marca')).toContain('Leonisa');
  });

  it('solo descarga la lámina que se ve y la siguiente (más las fotos de las tarjetas)', async () => {
    api.listarCodigos.mockResolvedValue([]);
    api.listar.mockResolvedValue([YANBAL, LEONISA, { ...YANBAL, id: '0b5b6f0e-4444-4c4c-9a9a-000000000004' }]);
    await abrir();
    expect(elemento.querySelectorAll('.lamina')).toHaveLength(3);
    expect(api.imagenPagina).toHaveBeenCalledTimes(2);
  });

  it('el stock ya no está en Inicio: queda un acceso a Explorar con cuántos hay', async () => {
    await abrir();
    expect(elemento.querySelector('app-tarjeta-producto')).toBeNull();
    const acceso = elemento.querySelector('#inicio-stock');
    expect(acceso?.getAttribute('href')).toBe('/catalogo');
    expect(acceso?.textContent).toContain('5 productos en stock');
    expect(enlaces('#inicio-preguntar')).toEqual(['/preguntar']);
    expect(enlaces('#inicio-como-comprar')).toEqual(['/como-comprar']);
  });

  it('sin productos en stock no lo anuncia', async () => {
    total = 0;
    await abrir();
    expect(elemento.querySelector('#inicio-stock')).toBeNull();
  });

  it('la portada avanza sola y se detiene con el botón de pausa o al salir de Inicio', async () => {
    await abrir();
    const { Carousel } = await import('primeng/carousel');
    const siguiente = vi.spyOn(Carousel.prototype, 'next').mockImplementation(() => undefined);
    vi.useFakeTimers();
    // Se vuelve a armar el reloj con el tiempo simulado.
    fixture.componentInstance.ionViewWillLeave();
    fixture.detectChanges();
    vi.advanceTimersByTime(INTERVALO_PORTADA_MS * 2);
    expect(siguiente).not.toHaveBeenCalled();
    fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    vi.advanceTimersByTime(INTERVALO_PORTADA_MS * 2);
    expect(siguiente).toHaveBeenCalledTimes(2);

    const pausa = elemento.querySelector<HTMLButtonElement>('button[aria-label="Detener la portada"]');
    pausa?.click();
    fixture.detectChanges();
    vi.advanceTimersByTime(INTERVALO_PORTADA_MS * 3);
    expect(siguiente).toHaveBeenCalledTimes(2);
    expect(pausa?.getAttribute('aria-label')).toBe('Mover la portada');
    siguiente.mockRestore();
  });

  it('RNF-06: sin conexión muestra la revista guardada en el celular y avisa que no es definitivo', async () => {
    conectividad.conectado = false;
    guardadas = [revistaDescargada(YANBAL, 9)];
    await abrir();
    expect(textos('[data-prueba="lamina-revista"] h2')).toEqual(['Campaña 13']);
    expect(elemento.querySelector<HTMLElement>('.lamina__imagen')?.style.backgroundImage).toContain('guardada/1.webp');
    expect(elemento.textContent).toContain('no definitivos');
    expect(api.imagenPagina).not.toHaveBeenCalled();
  });

  it('sin conexión y sin revistas guardadas lo explica, y se arma sola al volver la red', async () => {
    conectividad.conectado = false;
    await abrir();
    expect(elemento.textContent).toContain('Conéctate a internet para ver las revistas');
    conectividad.conectado = true;
    conectividad.cambiar(true);
    await refrescar();
    expect(elemento.querySelectorAll('.lamina').length).toBeGreaterThan(0);
  });

  it('error del servidor: mensaje claro, sin detalles técnicos, y «Reintentar» funciona', async () => {
    api.listar.mockRejectedValueOnce(new Error('stack interno'));
    await abrir();
    expect(elemento.textContent).toContain('No pudimos cargar las revistas');
    expect(elemento.textContent).not.toContain('stack interno');
    elemento.querySelector<HTMLButtonElement>('#inicio-reintentar')?.click();
    await refrescar();
    expect(elemento.querySelectorAll('.lamina').length).toBeGreaterThan(0);
  });

  it('sin revistas publicadas dice que pronto habrá', async () => {
    api.listar.mockResolvedValue([]);
    await abrir();
    expect(elemento.textContent).toContain('Pronto habrá revistas');
  });

  it('si una página no se puede descargar, la lámina queda con el color de la marca y su texto', async () => {
    api.imagenPagina.mockRejectedValue(new Error('404'));
    await abrir();
    const lamina = elemento.querySelector<HTMLElement>('.lamina');
    expect(lamina?.style.getPropertyValue('--marca-fondo')).toBe('#FC5823');
    expect(lamina?.textContent).toContain('Hojear la revista');
  });

  it('muestra la barra inferior con sus seis pestañas', async () => {
    await abrir();
    expect(enlaces('app-barra-pestanas a')).toEqual([
      '/inicio',
      '/catalogo',
      '/catalogos',
      '/carrito',
      '/guardados',
      '/cuenta',
    ]);
  });
});
