import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { Mocked, vi } from 'vitest';

import { CarritoEnPantalla } from '../../../carrito/presentacion/carrito-en-pantalla';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ApiTienda } from '../../../usuarios/aplicacion/puertos/api-tienda.puerto';
import { ConectividadFalsa } from '../../../usuarios/pruebas/dobles';
import { API_TIENDA } from '../../../usuarios/usuarios.providers';
import { GestionCatalogos } from '../../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { IndiceEncargo } from '../../aplicacion/casos-uso/indice-encargo.caso-uso';
import { ApiCatalogos } from '../../aplicacion/puertos/api-catalogos.puerto';
import { API_CATALOGOS } from '../../catalogos.providers';
import { CatalogoDescargado } from '../../dominio/catalogo';
import {
  CAMPANIA_YANBAL,
  CODIGOS_YANBAL,
  codigoRemoto,
  codigosYanbalLocales,
  crearApiCatalogosFalsa,
  ID_YANBAL,
  IndiceEncargoEnMemoria,
  indicePaginas,
  revistaDescargada,
} from '../../pruebas/datos-de-prueba';
import { CONSULTA_DOBLE_PAGINA, RevistaPage } from './revista.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

/** Simula el ancho de la pantalla (`matchMedia`) para el modo de doble página. */
function pantallaAncha(ancha: boolean): void {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta === CONSULTA_DOBLE_PAGINA && ancha,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function puntero(tipo: string, id: number, x: number, y = 100): PointerEvent {
  const evento = new Event(tipo, { bubbles: true }) as PointerEvent;
  Object.assign(evento, { pointerId: id, clientX: x, clientY: y });
  return evento;
}

// El primer test compila los componentes de PrimeNG: con la máquina cargada supera los 5 s.
describe('RevistaPage (D-119, parte C)', { timeout: 30000 }, () => {
  let api: Mocked<ApiCatalogos>;
  let tienda: Mocked<ApiTienda>;
  let urls: string[];
  /** Parte E: la revista guardada en el celular (por defecto, ninguna). */
  let guardada: CatalogoDescargado | null;
  let gestion: {
    revistaGuardada: ReturnType<typeof vi.fn>;
    urlPaginaGuardada: ReturnType<typeof vi.fn>;
  };
  let carrito: {
    contador: ReturnType<typeof signal<number>>;
    agregarEncargo: ReturnType<typeof vi.fn>;
  };
  const original = { crear: URL.createObjectURL, revocar: URL.revokeObjectURL };

  beforeEach(() => {
    api = crearApiCatalogosFalsa([CAMPANIA_YANBAL], { [ID_YANBAL]: CODIGOS_YANBAL });
    api.listarPaginas.mockResolvedValue(indicePaginas(ID_YANBAL, 5));
    tienda = { nombreComercial: vi.fn<ApiTienda['nombreComercial']>(async () => 'Carina Quintero') };
    urls = [];
    let n = 0;
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:prueba/${++n}`;
      urls.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn();
    pantallaAncha(false);
    guardada = null;
    gestion = {
      revistaGuardada: vi.fn(async () => guardada),
      urlPaginaGuardada: vi.fn(
        async (ficha: CatalogoDescargado, numero: number, tamanio: string) =>
          `http://localhost/_capacitor_file_/${ficha.rutaLocal}/${numero}-${tamanio}.webp`,
      ),
    };
    const contadorCarrito = signal(0);
    carrito = {
      contador: contadorCarrito,
      agregarEncargo: vi.fn(async (_codigo: unknown, _otra: unknown, cantidad = 1) => {
        contadorCarrito.update((n) => n + cantidad);
        return 'agregado';
      }),
    };
  });

  afterEach(() => {
    URL.createObjectURL = original.crear;
    URL.revokeObjectURL = original.revocar;
    vi.unstubAllGlobals();
  });

  async function abrir(url = `/catalogos/${ID_YANBAL}/revista`, conIndiceGuardado = true) {
    const local = new IndiceEncargoEnMemoria();
    if (conIndiceGuardado) local.codigos = codigosYanbalLocales();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'catalogos/:id/revista', component: RevistaPage }]),
        MessageService,
        { provide: API_CATALOGOS, useValue: api },
        { provide: API_TIENDA, useValue: tienda },
        { provide: IndiceEncargo, useValue: new IndiceEncargo(api, local, new ConectividadFalsa(true)) },
        { provide: CarritoEnPantalla, useValue: carrito },
        { provide: GestionCatalogos, useValue: gestion },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, RevistaPage);
    await refrescar(harness);
    return { harness, elemento: harness.routeNativeElement as HTMLElement };
  }

  async function refrescar(harness: RouterTestingHarness): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await esperar();
      harness.detectChanges();
    }
  }

  const paginasVisibles = (elemento: HTMLElement) =>
    Array.from(elemento.querySelectorAll<HTMLImageElement>('img.revista__pagina')).map((i) => i.alt);
  const contador = (elemento: HTMLElement) =>
    elemento.querySelector('.revista__contador')?.textContent?.trim();

  it('muestra «Catálogos de CARINA QUINTERO», el nombre del catálogo y la primera página', async () => {
    const { elemento } = await abrir();
    expect(elemento.querySelector('.revista__tienda')?.textContent).toContain('Catálogos de CARINA QUINTERO');
    expect(elemento.querySelector('h1')?.textContent).toContain(CAMPANIA_YANBAL.nombre);
    expect(paginasVisibles(elemento)).toEqual(['Página 1']);
    expect(contador(elemento)).toContain('1 / 5');
    // Pide la página que se ve y adelanta la siguiente; las imágenes llevan la sesión (blob:).
    expect(api.imagenPagina).toHaveBeenCalledWith(`/api/v1/catalogos/${ID_YANBAL}/paginas/1`);
    expect(api.imagenPagina).toHaveBeenCalledWith(`/api/v1/catalogos/${ID_YANBAL}/paginas/2`);
    expect(elemento.querySelector<HTMLImageElement>('img.revista__pagina')?.src).toMatch(/^blob:/);
  });

  it('sin nombre en «Mi negocio» dice solo «Catálogos»', async () => {
    tienda.nombreComercial.mockResolvedValue(null);
    const { elemento } = await abrir();
    expect(elemento.querySelector('.revista__tienda')?.textContent?.trim()).toBe('Catálogos');
  });

  it('pasa de página con las flechas, el teclado y deslizando; no pasa del final', async () => {
    const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista?pagina=4`);
    expect(contador(elemento)).toContain('4 / 5');

    elemento.querySelector<HTMLButtonElement>('.revista__siguiente')?.click();
    await refrescar(harness);
    expect(contador(elemento)).toContain('5 / 5');
    expect(elemento.querySelector<HTMLButtonElement>('.revista__siguiente')?.disabled).toBe(true);
    expect(TestBed.inject(Router).url).toContain('pagina=5');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await refrescar(harness);
    expect(contador(elemento)).toContain('4 / 5');

    // Deslizar a la izquierda = siguiente; a la derecha = anterior.
    const visor = elemento.querySelector('.revista__visor') as HTMLElement;
    visor.dispatchEvent(puntero('pointerdown', 1, 300));
    visor.dispatchEvent(puntero('pointerup', 1, 100));
    await refrescar(harness);
    expect(contador(elemento)).toContain('5 / 5');
    visor.dispatchEvent(puntero('pointerdown', 1, 100));
    visor.dispatchEvent(puntero('pointerup', 1, 130));
    await refrescar(harness);
    expect(contador(elemento)).toContain('5 / 5');
  });

  it('pellizcar con dos dedos amplía la página; ampliada, deslizar no cambia de página', async () => {
    const { harness, elemento } = await abrir();
    const visor = elemento.querySelector('.revista__visor') as HTMLElement;
    visor.dispatchEvent(puntero('pointerdown', 1, 100));
    visor.dispatchEvent(puntero('pointerdown', 2, 200));
    visor.dispatchEvent(puntero('pointermove', 2, 300));
    visor.dispatchEvent(puntero('pointerup', 2, 300));
    visor.dispatchEvent(puntero('pointerup', 1, 100));
    await refrescar(harness);
    expect(visor.classList).toContain('revista__visor--ampliada');
    expect((elemento.querySelector('.revista__pliego') as HTMLElement).style.width).toBe('200%');

    visor.dispatchEvent(puntero('pointerdown', 1, 300));
    visor.dispatchEvent(puntero('pointerup', 1, 100));
    await refrescar(harness);
    expect(contador(elemento)).toContain('1 / 5');

    visor.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await refrescar(harness);
    expect(visor.classList).not.toContain('revista__visor--ampliada');
  });

  it('en pantallas anchas se ve como revista abierta: portada sola y luego dos páginas', async () => {
    pantallaAncha(true);
    const { harness, elemento } = await abrir();
    expect(paginasVisibles(elemento)).toEqual(['Página 1']);
    elemento.querySelector<HTMLButtonElement>('.revista__siguiente')?.click();
    await refrescar(harness);
    expect(paginasVisibles(elemento)).toEqual(['Página 2', 'Página 3']);
    expect(contador(elemento)).toContain('2-3 / 5');
  });

  it('las miniaturas, «Ir a la página» y la búsqueda por código llevan a la página', async () => {
    const indice = indicePaginas(ID_YANBAL, 130);
    api.listarPaginas.mockResolvedValue(indice);
    const { harness, elemento } = await abrir();

    elemento.querySelector<HTMLButtonElement>('.revista__contador')?.click();
    await refrescar(harness);
    expect(api.imagenPagina).toHaveBeenCalledWith(`/api/v1/catalogos/${ID_YANBAL}/paginas/1?tamanio=miniatura`);
    const miniaturas = document.querySelectorAll<HTMLButtonElement>('.revista__miniatura');
    expect(miniaturas).toHaveLength(130);
    miniaturas[2].click();
    await refrescar(harness);
    expect(contador(elemento)).toContain('3 / 130');

    elemento.querySelector<HTMLButtonElement>('.revista__contador')?.click();
    await refrescar(harness);
    const irA = document.querySelector<HTMLInputElement>('#revista-ir-a');
    if (!irA) throw new Error('Falta el campo «Ir a la página».');
    irA.value = '10';
    irA.dispatchEvent(new Event('input'));
    irA.form?.dispatchEvent(new Event('submit'));
    await refrescar(harness);
    expect(contador(elemento)).toContain('10 / 130');

    // El código 2037 está en la página 127 del índice guardado en el celular.
    elemento.querySelector<HTMLButtonElement>('.revista__contador')?.click();
    await refrescar(harness);
    const codigo = document.querySelector<HTMLInputElement>('#revista-codigo');
    if (!codigo) throw new Error('Falta el campo del código.');
    codigo.value = '2037';
    codigo.dispatchEvent(new Event('input'));
    codigo.form?.dispatchEvent(new Event('submit'));
    await refrescar(harness);
    expect(contador(elemento)).toContain('127 / 130');
  });

  it('con el índice aún sin descargar, lo trae al abrir y la búsqueda por código lo espera', async () => {
    api.listarPaginas.mockResolvedValue(indicePaginas(ID_YANBAL, 130));
    api.listarCodigos.mockImplementation(async (id) => (id === ID_YANBAL ? CODIGOS_YANBAL : []));
    const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista`, false);
    expect(api.listarCodigos).toHaveBeenCalledWith(ID_YANBAL);
    elemento.querySelector<HTMLButtonElement>('.revista__contador')?.click();
    await refrescar(harness);
    const codigo = document.querySelector<HTMLInputElement>('#revista-codigo');
    if (!codigo) throw new Error('Falta el campo del código.');
    codigo.value = '2037';
    codigo.dispatchEvent(new Event('input'));
    codigo.form?.dispatchEvent(new Event('submit'));
    await refrescar(harness);
    expect(contador(elemento)).toContain('127 / 130');
  });

  it('un número de página o un código que no existe avisa y no se mueve', async () => {
    const { harness, elemento } = await abrir();
    const avisos = vi.spyOn(TestBed.inject(MessageService), 'add');
    elemento.querySelector<HTMLButtonElement>('.revista__contador')?.click();
    await refrescar(harness);
    const irA = document.querySelector<HTMLInputElement>('#revista-ir-a');
    if (!irA) throw new Error('Falta el campo «Ir a la página».');
    irA.value = '99';
    irA.dispatchEvent(new Event('input'));
    irA.form?.dispatchEvent(new Event('submit'));
    const codigo = document.querySelector<HTMLInputElement>('#revista-codigo');
    if (!codigo) throw new Error('Falta el campo del código.');
    codigo.value = '00000';
    codigo.dispatchEvent(new Event('input'));
    codigo.form?.dispatchEvent(new Event('submit'));
    await refrescar(harness);
    expect(avisos.mock.calls.map(([m]) => m.summary)).toEqual(['Esa página no existe', 'No encontramos ese código']);
    expect(contador(elemento)).toContain('1 / 5');
  });

  it('mientras el servidor dibuja las páginas avisa que la revista se está preparando', async () => {
    api.listarPaginas.mockResolvedValue({ estado: 'PROCESANDO', total: null, paginas: [] });
    const { elemento } = await abrir();
    expect(elemento.textContent).toContain('todavía se está preparando');
    expect(elemento.querySelector('.revista__visor')).toBeNull();
  });

  it('sin conexión lo dice y permite reintentar', async () => {
    api.listarPaginas.mockRejectedValueOnce(new ErrorSinConexion());
    const { harness, elemento } = await abrir();
    expect(elemento.textContent).toContain('Necesitas conexión a internet');
    elemento.querySelector<HTMLButtonElement>('#revista-reintentar')?.click();
    await refrescar(harness);
    expect(paginasVisibles(elemento)).toEqual(['Página 1']);
  });

  it('una página que no carga se puede reintentar', async () => {
    api.imagenPagina.mockRejectedValueOnce(new Error('red'));
    const { harness, elemento } = await abrir();
    expect(elemento.textContent).toContain('No se pudo cargar la página 1.');
    const reintentar = Array.from(elemento.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reintentar'),
    );
    reintentar?.click();
    await refrescar(harness);
    expect(paginasVisibles(elemento)).toEqual(['Página 1']);
  });

  it('libera las imágenes al salir de la revista', async () => {
    const { harness } = await abrir();
    expect(urls.length).toBeGreaterThan(0);
    harness.fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(urls.length);
  });

  it('parte E: sin conexión, la revista guardada se ve desde los archivos del celular', async () => {
    guardada = revistaDescargada(CAMPANIA_YANBAL, 4);
    api.listar.mockRejectedValue(new ErrorSinConexion());
    api.listarPaginas.mockRejectedValue(new ErrorSinConexion());
    tienda.nombreComercial.mockRejectedValue(new ErrorSinConexion());

    const { harness, elemento } = await abrir();

    expect(elemento.querySelector('.revista__nombre')?.textContent).toContain('Campaña 12 · 2026');
    expect(contador(elemento)).toContain('1 / 4');
    expect(elemento.querySelector<HTMLImageElement>('img.revista__pagina')?.src).toBe(
      `http://localhost/_capacitor_file_/catalogos/revistas/${ID_YANBAL}/1-grande.webp`,
    );
    expect(api.listarPaginas).not.toHaveBeenCalled();
    expect(api.imagenPagina).not.toHaveBeenCalled();
    // Los archivos del celular no son `blob:`: no hay nada que liberar.
    harness.fixture.destroy();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  describe('botones «Pedir» (parte D)', () => {
    const zona = (x: number, y: number) => ({ x, y, ancho: 8, alto: 2.5 });
    // Página 1: dos tonos de un producto y uno sin zona; página 2: un SET de combinación (D-111).
    const CODIGOS_REVISTA = [
      codigoRemoto('6232', 'Base en Polvo – Tono 1', '19.50', { precioNormal: '39.00', pagina: 1, zona: zona(10, 90) }),
      codigoRemoto('6233', 'Base en Polvo – Tono 2', '19.50', { precioNormal: '39.00', pagina: 1, zona: zona(30, 90) }),
      codigoRemoto('7777', 'Sin zona', '10.00', { pagina: 1 }),
      codigoRemoto('4683', 'Rímel Alargador – Negro', '19.50', {
        pagina: 2,
        combinacion: { grupo: 'p2-1', parte: 1 },
        zona: zona(10, 40),
      }),
      codigoRemoto('5104', 'Delineador Tattoo', '19.50', {
        pagina: 3,
        combinacion: { grupo: 'p2-1', parte: 2 },
        zona: zona(10, 40),
      }),
    ];

    beforeEach(() => {
      api.listarCodigos.mockResolvedValue(CODIGOS_REVISTA);
    });

    const botones = (elemento: HTMLElement) =>
      Array.from(elemento.querySelectorAll<HTMLButtonElement>('.revista__pedir'));
    const tarjeta = () => document.querySelector<HTMLElement>('[data-prueba="tarjeta-pedir"]');

    it('pone un botón por producto donde está impreso (los tonos juntos; sin zona, sin botón)', async () => {
      const { elemento } = await abrir();
      const [boton, ...resto] = botones(elemento);
      expect(resto).toHaveLength(0);
      expect(boton?.getAttribute('aria-label')).toBe('Pedir Base en Polvo');
      // Centro de la zona de los dos tonos: x de 10 a 38 → 24; y de 90 a 92.5 → 91.25.
      expect(boton?.style.left).toBe('24%');
      expect(boton?.style.top).toBe('91.25%');
    });

    it('la tarjeta muestra precio de oferta, precio normal tachado y los tonos; agrega con la cantidad', async () => {
      const { harness, elemento } = await abrir();
      botones(elemento)[0]?.click();
      await refrescar(harness);

      const ficha = tarjeta();
      expect(ficha?.textContent).toContain('Base en Polvo');
      expect(ficha?.querySelector('[data-prueba="precio-tarjeta"]')?.textContent).toContain('$19.50');
      expect(ficha?.querySelector('[data-prueba="precio-normal"]')?.textContent).toContain('$39.00');
      expect(ficha?.textContent).toContain('Elige la opción (2)');
      expect(ficha?.textContent).toContain('Por encargo');

      // Sube la cantidad a 2 con el botón «+» y agrega.
      const mas = ficha?.querySelector<HTMLButtonElement>('.p-inputnumber-increment-button');
      mas?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
      mas?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
      await refrescar(harness);
      const avisos = vi.spyOn(TestBed.inject(MessageService), 'add');
      ficha?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.click();
      await refrescar(harness);

      const [codigo, otra, cantidad] = carrito.agregarEncargo.mock.calls[0] ?? [];
      expect((codigo as { codigo: string }).codigo).toBe('6232');
      expect(otra).toBeNull();
      expect(cantidad).toBe(2);
      expect(avisos.mock.calls.map(([m]) => m.summary)).toEqual(['Añadido a tu pedido']);
      // RNF-12: el contador de «Mi pedido» se actualiza y la tarjeta se cierra.
      expect(elemento.querySelector('[data-prueba="contador-carrito"]')?.textContent).toContain('2');
      expect(tarjeta()).toBeNull();
    });

    it('D-111: un SET pide la otra parte; con una sola opción ya viene elegida y entran juntas', async () => {
      const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista?pagina=2`);
      botones(elemento)[0]?.click();
      await refrescar(harness);

      const ficha = tarjeta();
      expect(ficha?.querySelector('[data-prueba="aviso-set"]')).not.toBeNull();
      expect(ficha?.textContent).toContain('Otro producto del SET');
      ficha?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.click();
      await refrescar(harness);

      const [codigo, otra, cantidad] = carrito.agregarEncargo.mock.calls[0] ?? [];
      expect((codigo as { codigo: string }).codigo).toBe('4683');
      expect((otra as { codigo: string }).codigo).toBe('5104');
      expect(cantidad).toBe(1);
    });

    it('un SET sin la otra parte en el catálogo no se puede agregar', async () => {
      api.listarCodigos.mockResolvedValue(CODIGOS_REVISTA.filter((c) => c.codigo !== '5104'));
      const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista?pagina=2`);
      botones(elemento)[0]?.click();
      await refrescar(harness);

      expect(tarjeta()?.querySelector('[data-prueba="set-incompleto"]')).not.toBeNull();
      expect(tarjeta()?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.disabled).toBe(true);
    });

    it('tocar «Pedir» no pasa de página ni amplía', async () => {
      const { harness, elemento } = await abrir();
      const boton = botones(elemento)[0] as HTMLButtonElement;
      boton.dispatchEvent(puntero('pointerdown', 1, 300));
      boton.dispatchEvent(puntero('pointerup', 1, 100));
      boton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await refrescar(harness);
      expect(contador(elemento)).toContain('1 / 5');
      expect(elemento.querySelector('.revista__visor--ampliada')).toBeNull();
    });
  });
});
