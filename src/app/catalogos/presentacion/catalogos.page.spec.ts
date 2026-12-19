import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Mocked, vi } from 'vitest';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { GestionCatalogos } from '../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { ArchivosCatalogo } from '../aplicacion/puertos/archivos-catalogo.puerto';
import {
  CAMPANIA_LEONISA,
  CAMPANIA_YANBAL,
  catalogo,
  crearApiCatalogosFalsa,
  crearArchivosFalsos,
  descargado,
  ID_YANBAL,
  RepositorioCatalogosEnMemoria,
  revistaDescargada,
} from '../pruebas/datos-de-prueba';
import { CatalogosPage, MENSAJE_VACIO } from './catalogos.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

// El primer test compila los componentes de PrimeNG: con la máquina cargada supera los 5 s.
describe('CatalogosPage (P-033, D-65, RNF-12)', { timeout: 30000 }, () => {
  let api: Mocked<ApiCatalogos>;
  let repositorio: RepositorioCatalogosEnMemoria;
  let archivos: Mocked<ArchivosCatalogo>;
  let conectividad: ConectividadFalsa;

  async function abrir(): Promise<{
    fixture: ComponentFixture<CatalogosPage>;
    elemento: HTMLElement;
  }> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: CONECTIVIDAD, useValue: conectividad },
        {
          provide: GestionCatalogos,
          useFactory: () => new GestionCatalogos(api, repositorio, archivos, conectividad),
        },
      ],
    });
    const fixture = TestBed.createComponent(CatalogosPage);
    fixture.detectChanges();
    await refrescar(fixture);
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  async function refrescar(fixture: ComponentFixture<CatalogosPage>): Promise<void> {
    await esperar();
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
  }

  function boton(raiz: ParentNode, texto: string): HTMLButtonElement | undefined {
    return Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(texto),
    );
  }

  function capturarConfirmacion(fixture: ComponentFixture<CatalogosPage>): () => Confirmation | undefined {
    const servicio = fixture.debugElement.injector.get(ConfirmationService);
    let pedida: Confirmation | undefined;
    vi.spyOn(servicio, 'confirm').mockImplementation((c: Confirmation) => {
      pedida = c;
      return servicio;
    });
    return () => pedida;
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    repositorio = new RepositorioCatalogosEnMemoria();
    archivos = crearArchivosFalsos();
    conectividad = new ConectividadFalsa(true);
  });

  it('muestra una tarjeta PrimeNG por catálogo con ícono PDF, nombre, marca y tamaño', async () => {
    const { elemento } = await abrir();

    const tarjetas = elemento.querySelectorAll('p-card');
    expect(tarjetas).toHaveLength(2);
    const primera = tarjetas[0];
    expect(primera?.querySelector('.pi-file-pdf')).not.toBeNull();
    expect(primera?.textContent).toContain('Campaña 12 · 2026');
    expect(primera?.textContent).toContain('12.0 MB');
    const marca = primera?.querySelector<HTMLElement>('p-tag');
    expect(marca?.textContent).toContain('Yanbal');
    expect(marca?.style.getPropertyValue('--p-tag-primary-background')).toBe('#FC5823');
    expect(marca?.style.getPropertyValue('--p-tag-primary-color')).toBe('#1E293B');
    expect(boton(primera as ParentNode, 'Descargar')?.classList).toContain('p-button');
    expect(elemento.querySelector('app-barra-pestanas a[href="/catalogos"]')).not.toBeNull();
  });

  it('sin catálogos publicados muestra el estado vacío', async () => {
    api.listar.mockResolvedValue([]);
    const { elemento } = await abrir();

    expect(elemento.querySelector('.catalogos__vacio')?.textContent).toContain(MENSAJE_VACIO);
    expect(MENSAJE_VACIO).toBe('Tu vendedor todavía no ha publicado catálogos');
  });

  it('sin conexión y sin descargas explica que hace falta conexión', async () => {
    conectividad.conectado = false;
    const { elemento } = await abrir();

    expect(elemento.querySelector('p-message')?.textContent).toContain(
      'Sin conexión y sin catálogos descargados',
    );
    expect(elemento.querySelectorAll('p-card')).toHaveLength(0);
    expect(elemento.querySelector('#catalogos-reintentar')).not.toBeNull();
    expect(elemento.querySelector('.catalogos__vacio')).toBeNull();
  });

  it('sin conexión muestra los descargados con aviso, «Abrir» y «Quitar del celular»', async () => {
    conectividad.conectado = false;
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_LEONISA)]);
    const { elemento } = await abrir();

    expect(elemento.textContent).toContain('solo ves los catálogos guardados en este celular');
    const tarjetas = elemento.querySelectorAll('p-card');
    expect(tarjetas).toHaveLength(1);
    expect(tarjetas[0]?.textContent).toContain('En tu celular');
    expect(boton(elemento, 'Abrir')).toBeDefined();
    expect(boton(elemento, 'Quitar del celular')).toBeDefined();
    expect(boton(elemento, 'Descargar')).toBeUndefined();

    boton(elemento, 'Abrir')?.click();
    await esperar();
    expect(archivos.abrir).toHaveBeenCalledWith(`catalogos/${CAMPANIA_LEONISA.id}.pdf`);
  });

  it('con Wi-Fi descarga sin preguntar y la tarjeta pasa a «Abrir»', async () => {
    const { fixture, elemento } = await abrir();
    const confirmacion = capturarConfirmacion(fixture);

    boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')?.click();
    await refrescar(fixture);

    expect(confirmacion()).toBeUndefined();
    expect(archivos.descargar).toHaveBeenCalledWith(
      CAMPANIA_YANBAL.id,
      CAMPANIA_YANBAL.urlArchivo,
      expect.any(Function),
    );
    const primera = elemento.querySelectorAll('p-card')[0] as ParentNode;
    expect(boton(primera, 'Abrir')).toBeDefined();
    expect(boton(primera, 'Descargar')).toBeUndefined();
    expect(repositorio.filas.has(CAMPANIA_YANBAL.id)).toBe(true);
  });

  it('con datos móviles avisa el tamaño con p-confirmdialog antes de descargar', async () => {
    conectividad.tipo = 'movil';
    const { fixture, elemento } = await abrir();
    const confirmacion = capturarConfirmacion(fixture);

    boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')?.click();
    await refrescar(fixture);

    expect(confirmacion()?.header).toBe('¿Descargar sin Wi-Fi?');
    expect(confirmacion()?.message).toContain('12.0 MB');
    expect(archivos.descargar).not.toHaveBeenCalled();

    confirmacion()?.accept?.();
    await refrescar(fixture);
    expect(archivos.descargar).toHaveBeenCalledTimes(1);
  });

  it('muestra la barra de progreso mientras descarga', async () => {
    let terminar: (ruta: string) => void = () => undefined;
    archivos.descargar.mockImplementation(
      (_id, _url, alProgresar) =>
        new Promise<string>((resolver) => {
          alProgresar(0.3);
          terminar = resolver;
        }),
    );
    const { fixture, elemento } = await abrir();

    boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')?.click();
    await refrescar(fixture);

    const barra = elemento.querySelector('p-progressbar');
    expect(barra).not.toBeNull();
    expect(barra?.textContent).toContain('30');
    expect(boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')?.disabled).toBe(true);

    terminar(`catalogos/${CAMPANIA_YANBAL.id}.pdf`);
    await refrescar(fixture);
    expect(elemento.querySelector('p-progressbar')).toBeNull();
  });

  it('una descarga fallida avisa con un toast', async () => {
    archivos.descargar.mockRejectedValueOnce(new Error('Error downloading file'));
    const { fixture, elemento } = await abrir();
    const mensajes = TestBed.inject(MessageService);
    const agregar = vi.spyOn(mensajes, 'add');

    boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')?.click();
    await refrescar(fixture);

    expect(agregar).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'No pudimos descargar el catálogo' }),
    );
  });

  it('«Quitar del celular» pide confirmación y, al aceptar, borra el PDF', async () => {
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL)]);
    const { fixture, elemento } = await abrir();
    const confirmacion = capturarConfirmacion(fixture);

    boton(elemento, 'Quitar del celular')?.click();
    expect(confirmacion()?.header).toBe('¿Quitar del celular?');
    expect(archivos.borrar).not.toHaveBeenCalled();

    confirmacion()?.accept?.();
    await refrescar(fixture);

    expect(archivos.borrar).toHaveBeenCalledWith(`catalogos/${CAMPANIA_YANBAL.id}.pdf`);
    expect(repositorio.filas.size).toBe(0);
    expect(boton(elemento.querySelectorAll('p-card')[0] as ParentNode, 'Descargar')).toBeDefined();
  });

  it('al volver la conexión recarga la lista del servidor', async () => {
    conectividad.conectado = false;
    const { fixture, elemento } = await abrir();
    expect(elemento.querySelectorAll('p-card')).toHaveLength(0);

    conectividad.cambiar(true);
    await refrescar(fixture);

    expect(elemento.querySelectorAll('p-card')).toHaveLength(2);
    expect(elemento.querySelector('p-message')).toBeNull();
  });

  it('D-119: con las páginas listas ofrece «Ver revista»; mientras se dibujan, solo el PDF', async () => {
    const conRevista = catalogo(CAMPANIA_YANBAL.id, CAMPANIA_YANBAL.nombre, {
      paginas: { estado: 'LISTA', total: 148, url: `/api/v1/catalogos/${CAMPANIA_YANBAL.id}/paginas` },
    });
    const preparando = catalogo(CAMPANIA_LEONISA.id, CAMPANIA_LEONISA.nombre, {
      marca: 'leonisa',
      paginas: { estado: 'PROCESANDO', total: null, url: `/api/v1/catalogos/${CAMPANIA_LEONISA.id}/paginas` },
    });
    api.listar.mockResolvedValue([conRevista, preparando]);
    const { elemento } = await abrir();

    const [tarjetaYanbal, tarjetaLeonisa] = Array.from(elemento.querySelectorAll('p-card'));
    const enlace = tarjetaYanbal.querySelector<HTMLAnchorElement>('a.catalogos__revista');
    expect(enlace?.textContent).toContain('Ver revista');
    expect(enlace?.getAttribute('href')).toBe(`/catalogos/${CAMPANIA_YANBAL.id}/revista`);
    expect(tarjetaLeonisa.querySelector('a.catalogos__revista')).toBeNull();
    expect(boton(tarjetaLeonisa, 'PDF')).toBeDefined();
  });
  describe('revista sin conexión (D-119, parte E)', () => {
    const CON_REVISTA = catalogo(ID_YANBAL, 'Campaña 12 · 2026', {
      paginas: { estado: 'LISTA', total: 148, url: `/api/v1/catalogos/${ID_YANBAL}/paginas` },
    });

    it('en el celular ofrece «Descargar revista» con su peso aproximado y la guarda', async () => {
      api = crearApiCatalogosFalsa([CON_REVISTA]);
      conectividad.tipo = 'movil';
      const { fixture, elemento } = await abrir();
      const confirmacion = capturarConfirmacion(fixture);
      const agregar = vi.spyOn(TestBed.inject(MessageService), 'add');
      const tarjeta = elemento.querySelector('p-card') as ParentNode;

      expect(tarjeta.textContent).toContain('≈ 26.0 MB');
      expect(boton(tarjeta, 'Descargar PDF')).toBeUndefined();
      boton(tarjeta, 'Descargar revista')?.click();
      await refrescar(fixture);

      expect(confirmacion()?.message).toContain('La revista de «Campaña 12 · 2026» pesa ≈ 26.0 MB');
      confirmacion()?.accept?.();
      await refrescar(fixture);

      expect(archivos.descargarRevista).toHaveBeenCalledTimes(1);
      expect(agregar).toHaveBeenCalledWith(
        expect.objectContaining({ severity: 'success', summary: 'Revista descargada' }),
      );
      const guardada = elemento.querySelector('p-card') as ParentNode;
      expect(guardada.textContent).toContain('En tu celular');
      expect(boton(guardada, 'Abrir PDF')).toBeUndefined();
      expect(boton(guardada, 'Quitar del celular')).toBeDefined();
      expect(guardada.querySelector('a.catalogos__revista')).not.toBeNull();
    });

    it('sin conexión, la revista guardada sigue con «Ver revista»', async () => {
      conectividad.conectado = false;
      repositorio = new RepositorioCatalogosEnMemoria([revistaDescargada(CAMPANIA_YANBAL, 148)]);
      const { elemento } = await abrir();
      const tarjeta = elemento.querySelector('p-card') as ParentNode;

      expect(tarjeta.querySelector('a.catalogos__revista')?.getAttribute('href')).toBe(
        `/catalogos/${ID_YANBAL}/revista`,
      );
      expect(boton(tarjeta, 'Abrir PDF')).toBeUndefined();
    });

    it('en el navegador sigue abriendo el PDF (la revista se ve en línea)', async () => {
      api = crearApiCatalogosFalsa([CON_REVISTA]);
      archivos = crearArchivosFalsos(false);
      const { elemento } = await abrir();
      const tarjeta = elemento.querySelector('p-card') as ParentNode;

      expect(boton(tarjeta, 'Descargar revista')).toBeUndefined();
      expect(boton(tarjeta, 'Abrir PDF')).toBeDefined();
      expect(tarjeta.textContent).toContain('12.0 MB');
    });
  });
});
