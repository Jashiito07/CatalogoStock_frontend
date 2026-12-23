import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';
import { Mocked, vi } from 'vitest';

import { CarritoEnPantalla } from '../../../carrito/presentacion/carrito-en-pantalla';
import { CONECTIVIDAD } from '../../../compartido/compartido.providers';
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
  CAMPANIA_LEONISA,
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
import { RevistaPage } from './revista.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

// El primer test compila los componentes de PrimeNG: con la máquina cargada supera los 5 s.
describe('RevistaPage (D-119; D-177: revista abierta)', { timeout: 30000 }, () => {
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
    tienda = { nombreComercial: vi.fn<ApiTienda['nombreComercial']>(async () => 'Carina Quintero'), whatsapp: vi.fn<ApiTienda['whatsapp']>(async () => null), delivery: vi.fn<ApiTienda['delivery']>(async () => null) };
    urls = [];
    let n = 0;
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:prueba/${++n}`;
      urls.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn();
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
        { provide: CONECTIVIDAD, useValue: new ConectividadFalsa(true) },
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

  /** Las páginas ya descargadas: las que se ven y las de las hojas de al lado. */
  const paginasVisibles = (elemento: HTMLElement) =>
    Array.from(elemento.querySelectorAll<HTMLImageElement>('img.lamina__imagen')).map((i) => i.alt);
  const contador = (elemento: HTMLElement) =>
    elemento.querySelector('.revista__contador')?.textContent?.trim();

  it('muestra «Catálogos de CARINA QUINTERO», el nombre del catálogo y la primera página', async () => {
    const { elemento } = await abrir();
    expect(elemento.querySelector('.revista__tienda')?.textContent).toContain('Catálogos de CARINA QUINTERO');
    expect(elemento.querySelector('h1')?.textContent).toContain(CAMPANIA_YANBAL.nombre);
    // D-177: la portada y las hojas de al lado, listas para pasar; el contador dice cuáles se ven.
    expect(paginasVisibles(elemento)).toEqual(['Página 1', 'Página 2', 'Página 3', 'Página 4']);
    expect(contador(elemento)).toContain('1 / 5');
    // Las imágenes llevan la sesión (blob:).
    expect(api.imagenPagina).toHaveBeenCalledWith(`/api/v1/catalogos/${ID_YANBAL}/paginas/1`);
    expect(elemento.querySelector<HTMLImageElement>('img.lamina__imagen')?.src).toMatch(/^blob:/);
    // Con una sola revista no hay pestañas de marca.
    expect(elemento.querySelector('app-marcas-revista')).toBeNull();
  });

  it('REV2: con revistas de otras marcas muestra una pestaña por marca', async () => {
    api.listar.mockResolvedValue([
      CAMPANIA_YANBAL,
      { ...CAMPANIA_LEONISA, paginas: { estado: 'LISTA', total: 3, url: '/x' } },
    ]);
    const { elemento } = await abrir();
    const pestanas = Array.from(elemento.querySelectorAll<HTMLAnchorElement>('.marca'));
    expect(pestanas.map((a) => a.textContent?.trim())).toEqual(['Yanbal', 'Leonisa']);
    expect(pestanas[0]?.getAttribute('aria-current')).toBe('page');
  });

  it('D-177: las hojas se pasan con las flechas y solo se tocan las páginas que se ven', async () => {
    const { harness, elemento } = await abrir();
    const flecha = (nombre: string) => elemento.querySelector<HTMLButtonElement>(`[aria-label="${nombre}"]`);
    const activas = () => Array.from(elemento.querySelectorAll('.libro__cara:not([inert])')).map((p) => p.id);
    expect(flecha('Páginas anteriores')?.disabled).toBe(true);
    expect(activas()).toEqual(['revista-pagina-1']);

    flecha('Páginas siguientes')?.click();
    await refrescar(harness);
    expect(contador(elemento)).toContain('2 – 3 / 5');
    expect(activas().sort()).toEqual(['revista-pagina-2', 'revista-pagina-3']);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await refrescar(harness);
    expect(contador(elemento)).toContain('4 – 5 / 5');
    expect(flecha('Páginas siguientes')?.disabled).toBe(true);
  });

  describe('D-177: con el dedo', () => {
    const dedo = (elemento: HTMLElement) => {
      const mesa = elemento.querySelector<HTMLElement>('.libro__mesa');
      if (!mesa) throw new Error('Falta la revista abierta.');
      Object.defineProperty(mesa, 'clientWidth', { value: 400 });
      Object.defineProperty(mesa, 'clientHeight', { value: 300 });
      return (tipo: string, x: number, y: number) =>
        mesa.dispatchEvent(new PointerEvent(tipo, { clientX: x, clientY: y, isPrimary: true, bubbles: true }));
    };

    it('deslizar de lado pasa la hoja; hacia abajo no (eso es recargar)', async () => {
      const { harness, elemento } = await abrir();
      const mover = dedo(elemento);
      mover('pointerdown', 300, 100);
      mover('pointermove', 200, 100);
      mover('pointerup', 200, 100);
      await refrescar(harness);
      expect(contador(elemento)).toContain('2 – 3 / 5');

      mover('pointerdown', 200, 50);
      mover('pointermove', 190, 200);
      mover('pointerup', 100, 200);
      await refrescar(harness);
      expect(contador(elemento)).toContain('2 – 3 / 5');
    });

    it('tocar la página la acerca y otro toque la aleja', async () => {
      const { harness, elemento } = await abrir();
      const mover = dedo(elemento);
      const zoom = () => elemento.querySelector<HTMLElement>('.libro__zoom')?.style.transform;
      const tocar = async () => {
        mover('pointerdown', 100, 100);
        mover('pointerup', 100, 100);
        await refrescar(harness);
      };
      await tocar();
      expect(zoom()).toContain('scale(2.2)');
      await tocar();
      expect(zoom()).toBe('');
    });

    it('D-182: con dos dedos se agranda al gusto y al juntarlos vuelve a su tamaño', async () => {
      const { harness, elemento } = await abrir();
      dedo(elemento);
      const mesa = elemento.querySelector<HTMLElement>('.libro__mesa')!;
      const mover = (tipo: string, pointerId: number, x: number) =>
        mesa.dispatchEvent(
          new PointerEvent(tipo, { pointerId, clientX: x, clientY: 0, isPrimary: pointerId === 1, bubbles: true }),
        );
      const zoom = () => elemento.querySelector<HTMLElement>('.libro__zoom')?.style.transform;
      const pellizco = async (hasta: number) => {
        mover('pointerdown', 1, -50);
        mover('pointerdown', 2, 50);
        mover('pointermove', 1, -hasta);
        mover('pointermove', 2, hasta);
        mover('pointerup', 2, hasta);
        mover('pointerup', 1, -hasta);
        await refrescar(harness);
      };
      await pellizco(150);
      expect(zoom()).toContain('scale(3)');
      await pellizco(1000);
      expect(zoom()).toContain('scale(5)');
      await pellizco(5);
      expect(zoom()).toBe('');
      expect(contador(elemento)).toContain('1 / 5');
    });

    it('con el celular parado la revista se gira, y el dedo también', async () => {
      vi.stubGlobal('matchMedia', () => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      const { harness, elemento } = await abrir();
      expect(elemento.querySelector('.revista__marco--girado')).not.toBeNull();
      expect(document.body.classList).toContain('revista-girada');
      expect(elemento.querySelector('[aria-label="Actualizar la revista"]')).not.toBeNull();
      // De abajo hacia arriba en la pantalla es de derecha a izquierda en la revista.
      const mover = dedo(elemento);
      mover('pointerdown', 100, 300);
      mover('pointermove', 100, 200);
      mover('pointerup', 100, 200);
      await refrescar(harness);
      expect(contador(elemento)).toContain('2 – 3 / 5');
      harness.fixture.destroy();
      expect(document.body.classList).not.toContain('revista-girada');
    });
  });

  it('sin nombre en «Mi negocio» dice solo «Catálogos»', async () => {
    tienda.nombreComercial.mockResolvedValue(null);
    const { elemento } = await abrir();
    expect(elemento.querySelector('.revista__tienda')?.textContent?.trim()).toBe('Catálogos');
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
    expect(contador(elemento)).toContain('10 – 11 / 130');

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
    expect(elemento.querySelector('.revista__feed')).toBeNull();
  });

  it('sin conexión lo dice y permite reintentar', async () => {
    api.listarPaginas.mockRejectedValueOnce(new ErrorSinConexion());
    const { harness, elemento } = await abrir();
    expect(elemento.textContent).toContain('Necesitas conexión a internet');
    elemento.querySelector<HTMLButtonElement>('#revista-reintentar')?.click();
    await refrescar(harness);
    expect(paginasVisibles(elemento)).toContain('Página 1');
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
    expect(paginasVisibles(elemento)).toContain('Página 1');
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
    expect(elemento.querySelector<HTMLImageElement>('img.lamina__imagen')?.src).toBe(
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
      codigoRemoto('8888', 'Colonia Única', '12.00', { precioNormal: '24.00', pagina: 4, zona: zona(40, 50) }),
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
      Array.from(elemento.querySelectorAll<HTMLButtonElement>('.lamina__pedir'));
    const botonesDe = (elemento: HTMLElement, pagina: number) =>
      Array.from(elemento.querySelectorAll<HTMLButtonElement>(`#revista-pagina-${pagina} .lamina__pedir`));
    const tarjeta = () => document.querySelector<HTMLElement>('[data-prueba="tarjeta-pedir"]');
    const rapida = () => document.querySelector<HTMLElement>('[data-prueba="vista-rapida"]');
    const exito = () => document.querySelector<HTMLElement>('[data-prueba="agregado-exito"]');

    /** REV2: «Pedir» abre la tarjeta flotante; «Ver detalle» abre la ficha completa. */
    async function abrirFicha(harness: RouterTestingHarness, boton: HTMLButtonElement | undefined) {
      boton?.click();
      await refrescar(harness);
      rapida()?.querySelector<HTMLButtonElement>('#rapida-detalle')?.click();
      await refrescar(harness);
    }

    it('D-138: un código también tiene «Pedir» en las otras páginas donde aparece; D-140: cada página tiene «Enviar»', async () => {
      api.listarCodigos.mockResolvedValue([
        ...CODIGOS_REVISTA.filter((c) => c.codigo !== '8888'),
        { ...CODIGOS_REVISTA.find((c) => c.codigo === '8888')!, ubicaciones: [{ pagina: 2, zona: zona(60, 20), recorte: null }] },
      ]);
      const { elemento } = await abrir();
      const etiquetas = (pagina: number) => botonesDe(elemento, pagina).map((b) => b.getAttribute('aria-label') ?? '');
      expect(etiquetas(4).some((e) => e.includes('Colonia Única'))).toBe(true);
      expect(etiquetas(2).some((e) => e.includes('Colonia Única'))).toBe(true);
      expect(elemento.querySelector('#revista-pagina-2 [data-compartir="2"]')).not.toBeNull();
    });

    it('D-153: «Enviar por WhatsApp» es solo el ícono y alterna de lado (par a la izquierda, impar a la derecha)', async () => {
      const { elemento } = await abrir();
      const par = elemento.querySelector<HTMLButtonElement>('#revista-pagina-2 [data-compartir="2"]');
      expect(par?.classList).toContain('lamina__compartir--izquierda');
      expect(par?.textContent?.trim()).toBe('');
      expect(par?.getAttribute('aria-label')).toBe('Enviar la página 2 por WhatsApp');
      const impar = elemento.querySelector<HTMLButtonElement>('[data-compartir="1"], [data-compartir="3"]');
      expect(impar?.classList).not.toContain('lamina__compartir--izquierda');
    });

    it('REV2: el botón es la manito y se despliega solo en «Pedir» al ver la página', async () => {
      const { elemento } = await abrir();
      const [boton] = botonesDe(elemento, 1);
      expect(boton?.querySelector('.lamina__manito svg')).not.toBeNull();
      expect(boton?.textContent?.trim()).toBe('Pedir');
      expect(boton?.classList).toContain('lamina__pedir--abierto');
    });

    it('REV2: «Pedir» abre la tarjeta flotante con precio normal tachado, oferta y «Ver detalle»', async () => {
      const { harness, elemento } = await abrir();
      botonesDe(elemento, 1)[0]?.click();
      await refrescar(harness);

      const tarjetita = rapida();
      expect(tarjetita?.querySelector('#rapida-nombre')?.textContent).toContain('Base en Polvo');
      expect(tarjetita?.querySelector('[data-prueba="rapida-precio-normal"]')?.textContent).toContain('$39.00');
      expect(tarjetita?.textContent).toContain('Precio oferta');
      expect(tarjetita?.querySelector('[data-prueba="descuento"]')?.textContent).toBe('50 % dscto.');
      expect(tarjetita?.querySelector('[data-prueba="rapida-precio"]')?.textContent).toContain('$19.50');
      expect(tarjetita?.querySelector('[data-prueba="rapida-opciones"]')?.textContent).toContain('2 opciones');
      // Con dos tonos, «Lo quiero en mi pedido» lleva a la ficha para elegir el tono.
      tarjetita?.querySelector<HTMLButtonElement>('#rapida-lo-quiero')?.click();
      await refrescar(harness);
      expect(rapida()).toBeNull();
      expect(tarjeta()?.textContent).toContain('Elige tu variante favorita');
      expect(carrito.agregarEncargo).not.toHaveBeenCalled();
    });

    it('REV2: un producto de una sola opción se agrega desde la tarjeta y sale «¡Agregado con éxito!»', async () => {
      const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista?pagina=4`);
      botonesDe(elemento, 4)[0]?.click();
      await refrescar(harness);
      rapida()?.querySelector<HTMLButtonElement>('#rapida-lo-quiero')?.click();
      await refrescar(harness);

      const [codigo, otra, cantidad] = carrito.agregarEncargo.mock.calls[0] ?? [];
      expect((codigo as { codigo: string }).codigo).toBe('8888');
      expect(otra).toBeNull();
      expect(cantidad).toBe(1);
      expect(rapida()).toBeNull();
      expect(exito()?.textContent).toContain('¡Agregado con éxito!');
      expect(exito()?.textContent).toContain('Colonia Única');
      expect(exito()?.querySelector('[data-prueba="exito-precio"]')?.textContent).toContain('$12.00');
      // RNF-12: el contador de «Mi pedido» sube; «Seguir explorando» cierra el aviso.
      expect(elemento.querySelector('[data-prueba="contador-carrito"]')?.textContent).toContain('1');
      exito()?.querySelector<HTMLButtonElement>('#exito-seguir')?.click();
      await refrescar(harness);
      expect(exito()).toBeNull();
    });

    it('pone un botón por producto donde está impreso (los tonos juntos; sin zona, sin botón)', async () => {
      const { elemento } = await abrir();
      const [boton, ...resto] = botonesDe(elemento, 1);
      expect(resto).toHaveLength(0);
      expect(boton?.getAttribute('aria-label')).toBe('Pedir Base en Polvo');
      // Centro de la zona de los dos tonos: x de 10 a 38 → 24; y de 90 a 92.5 → 91.25.
      expect(boton?.style.left).toBe('24%');
      expect(boton?.style.top).toBe('91.25%');
    });

    it('la ficha muestra precio de oferta, precio normal tachado y los tonos; agrega con la cantidad', async () => {
      const { harness, elemento } = await abrir();
      await abrirFicha(harness, botones(elemento)[0]);

      const ficha = tarjeta();
      // REV2: el nombre del producto va arriba, en el encabezado de la ficha.
      expect(document.querySelector('.revista__hoja--tarjeta')?.textContent).toContain('Base en Polvo');
      expect(ficha?.querySelector('[data-prueba="precio-tarjeta"]')?.textContent).toContain('$19.50');
      expect(ficha?.querySelector('[data-prueba="precio-normal"]')?.textContent).toContain('$39.00');
      // REV2: «Elige tu variante favorita»; sin colores, píldoras con el nombre.
      expect(ficha?.textContent).toContain('Elige tu variante favorita');
      expect(ficha?.querySelectorAll('.muestra')).toHaveLength(2);
      expect(ficha?.querySelector('.muestra--tono')).toBeNull();
      expect(ficha?.textContent).toContain('Por encargo');
      // D-156: ninguna opción viene marcada y no se puede pedir hasta elegir una.
      expect(ficha?.querySelector('[data-prueba="opcion-elegida"]')).toBeNull();
      expect(ficha?.querySelector('[data-prueba="falta-elegir"]')).not.toBeNull();
      expect(ficha?.querySelector('[data-prueba="aviso-elegir"]')).not.toBeNull();
      expect(ficha?.querySelector('.tarjeta__codigo')).toBeNull();
      expect(ficha?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.disabled).toBe(true);
      ficha?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.click();
      await refrescar(harness);
      expect(carrito.agregarEncargo).not.toHaveBeenCalled();
      ficha?.querySelectorAll<HTMLButtonElement>('.muestra')[0]?.click();
      await refrescar(harness);
      expect(ficha?.querySelector('[data-prueba="opcion-elegida"]')?.textContent).toBe('Tono 1');
      expect(ficha?.querySelector('[data-prueba="aviso-elegir"]')).toBeNull();
      expect(ficha?.querySelector('.tarjeta__codigo')?.textContent).toContain('6232');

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
      expect(avisos).not.toHaveBeenCalled();
      // RNF-12: el contador de «Mi pedido» se actualiza, la ficha se cierra y sale el aviso con el total.
      expect(elemento.querySelector('[data-prueba="contador-carrito"]')?.textContent).toContain('2');
      expect(tarjeta()).toBeNull();
      expect(exito()?.textContent).toContain('Base en Polvo – Tono 1');
      expect(exito()?.textContent).toContain('× 2');
      expect(exito()?.querySelector('[data-prueba="exito-precio"]')?.textContent).toContain('$39.00');
    });

    it('D-111: un SET pide la otra parte; con una sola opción ya viene elegida y entran juntas', async () => {
      const { harness, elemento } = await abrir(`/catalogos/${ID_YANBAL}/revista?pagina=2`);
      await abrirFicha(harness, botonesDe(elemento, 2)[0]);

      const ficha = tarjeta();
      expect(ficha?.textContent).toContain('Pídemelos juntos');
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
      await abrirFicha(harness, botonesDe(elemento, 2)[0]);

      expect(tarjeta()?.querySelector('[data-prueba="set-incompleto"]')).not.toBeNull();
      expect(tarjeta()?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.disabled).toBe(true);
    });

    it('REV2: con el color de cada tono, la ficha muestra círculos y se elige tocando uno', async () => {
      api.listarCodigos.mockResolvedValue(
        CODIGOS_REVISTA.map((c) =>
          c.codigo === '6232' ? { ...c, color: '#DAB38B' } : c.codigo === '6233' ? { ...c, color: '#c69b76' } : c,
        ),
      );
      const { harness, elemento } = await abrir();
      await abrirFicha(harness, botonesDe(elemento, 1)[0]);

      const circulos = Array.from(tarjeta()?.querySelectorAll<HTMLButtonElement>('.muestra--tono') ?? []);
      expect(circulos).toHaveLength(2);
      expect(circulos[0]?.querySelector<HTMLElement>('.muestra__circulo')?.style.getPropertyValue('--muestra')).toBe('#dab38b');
      expect(circulos[0]?.getAttribute('aria-checked')).toBe('false');
      circulos[1]?.click();
      await refrescar(harness);
      expect(tarjeta()?.querySelector('[data-prueba="opcion-elegida"]')?.textContent).toBe('Tono 2');
      tarjeta()?.querySelector<HTMLButtonElement>('#tarjeta-agregar')?.click();
      await refrescar(harness);
      expect((carrito.agregarEncargo.mock.calls[0]?.[0] as { codigo: string }).codigo).toBe('6233');
    });

    it('D-172: el tono con foto muestra la uña o el labio de la página, con su nombre debajo', async () => {
      const muestra = { x: 40, y: 50, ancho: 7.5, alto: 5.8 };
      api.listarCodigos.mockResolvedValue(
        CODIGOS_REVISTA.map((c) => (['6232', '6233'].includes(c.codigo) ? { ...c, color: '#dab38b', muestra } : c)),
      );
      const { harness, elemento } = await abrir();
      await abrirFicha(harness, botonesDe(elemento, 1)[0]);
      const circulos = Array.from(tarjeta()?.querySelectorAll<HTMLElement>('.muestra--tono') ?? []);
      expect(circulos).toHaveLength(2);
      expect(circulos[0]?.querySelector<HTMLElement>('.muestra__foto')?.style.backgroundImage).toContain('url(');
      expect(circulos[0]?.querySelector('.muestra__nombre')?.textContent).toBe('Tono 1');
    });

    it('D-171: en una oferta 2x1 se eligen los dos en la ficha y se agregan juntos, sin cobrar el segundo', async () => {
      api.listarCodigos.mockResolvedValue(
        CODIGOS_REVISTA.map((c) => (['6232', '6233'].includes(c.codigo) ? { ...c, dosPorUno: true } : c)),
      );
      const { harness, elemento } = await abrir();
      await abrirFicha(harness, botonesDe(elemento, 1)[0]);
      const ficha = tarjeta();
      const opciones = () => Array.from(ficha?.querySelectorAll<HTMLButtonElement>('.muestra') ?? []);
      const agregar = () => ficha?.querySelector<HTMLButtonElement>('#tarjeta-agregar');
      // Dos grupos: el 1.º y el 2.º, con los mismos tonos.
      expect(opciones()).toHaveLength(4);
      opciones()[0]?.click();
      await refrescar(harness);
      expect(ficha?.querySelector('[data-prueba="aviso-segundo"]')).not.toBeNull();
      expect(agregar()?.disabled).toBe(true);
      opciones()[3]?.click();
      await refrescar(harness);
      // Cambiar el 1.º no borra el 2.º.
      opciones()[1]?.click();
      await refrescar(harness);
      opciones()[0]?.click();
      await refrescar(harness);
      expect(ficha?.querySelector('[data-prueba="segundo-elegido"]')?.textContent).toBe('Tono 2');
      expect(ficha?.querySelector('[data-prueba="total-dos-por-uno"]')?.textContent).toMatch(/2\s*productos y pagas\s*\$19\.50/);
      agregar()?.click();
      await refrescar(harness);

      const [primero, segundo, cantidad] = carrito.agregarEncargo.mock.calls[0] ?? [];
      expect((primero as { codigo: string }).codigo).toBe('6232');
      expect((segundo as { codigo: string }).codigo).toBe('6233');
      expect(cantidad).toBe(1);
      expect(exito()?.textContent).toContain('2x1: Base en Polvo – Tono 1 + Base en Polvo – Tono 2');
    });

    it('REV2: «Productos» muestra los de las páginas que se ven; tocar uno abre su tarjeta', async () => {
      const { harness, elemento } = await abrir();
      elemento.querySelector<HTMLButtonElement>('#revista-productos')?.click();
      await refrescar(harness);
      const productos = Array.from(
        document.querySelectorAll<HTMLButtonElement>('app-productos-pagina .producto'),
      );
      expect(productos).toHaveLength(1);
      expect(productos[0]?.textContent).toContain('Base en Polvo');
      expect(productos[0]?.textContent).toContain('$19.50');
      expect(productos[0]?.textContent).toContain('2 opciones');
      productos[0]?.click();
      await refrescar(harness);
      expect(rapida()?.querySelector('#rapida-nombre')?.textContent).toContain('Base en Polvo');
    });
  });
});
