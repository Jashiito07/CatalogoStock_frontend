import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';

import { BaseDatosLocal } from '../compartido/aplicacion/puertos/base-datos-local.puerto';
import { CONECTIVIDAD } from '../compartido/compartido.providers';
import { Dinero } from '../compartido/dominio/dinero';
import { GestorSesion } from '../usuarios/aplicacion/gestor-sesion';
import { SESION_CORREO_VERIFICADO } from '../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../usuarios/pruebas/dobles';
import { AlmacenFidelidad, GestionFidelidad } from './aplicacion/gestion-fidelidad';
import { descuentoEstimado, esAlbum, puedeUsarPremio, textoPremio } from './dominio/fidelidad';
import { AlmacenFidelidadSqlite, claveAlbum } from './infraestructura/fidelidad.adaptadores';
import { AlbumFidelidadComponent } from './presentacion/album-fidelidad.component';
import { FidelidadPage } from './presentacion/fidelidad.page';
import { album, proveerFidelidadFalsa } from './pruebas/dobles';

const precio = (texto: string) => Dinero.desdeTexto(texto);
const USUARIO = SESION_CORREO_VERIFICADO.usuario.id;

class AlmacenEnMemoria implements AlmacenFidelidad {
  copias = new Map<string, ReturnType<typeof album>>();
  async leer(usuarioId: string) {
    return this.copias.get(usuarioId) ?? null;
  }
  async guardar(usuarioId: string, valor: ReturnType<typeof album>) {
    this.copias.set(usuarioId, valor);
  }
}

describe('Programa de fidelidad en la app (FID, D-97 a D-102)', () => {
  describe('dominio', () => {
    it('valida el álbum del servidor', () => {
      expect(esAlbum(album())).toBe(true);
      expect(esAlbum(album({ premio: { estado: 'RESERVADO', pedidoId: 'p1' } }))).toBe(true);
      expect(esAlbum({ ...album(), fichas: 6 })).toBe(false);
      expect(esAlbum({ ...album(), premio: { estado: 'USADO', pedidoId: null } })).toBe(false);
      expect(esAlbum(null)).toBe(false);
    });

    it('D-99/D-128: se puede usar el premio solo si está disponible y el programa encendido', () => {
      const disponible = { estado: 'DISPONIBLE' as const, pedidoId: null };
      expect(puedeUsarPremio(album({ premio: disponible }))).toBe(true);
      expect(puedeUsarPremio(album({ activo: false, premio: disponible }))).toBe(false);
      expect(puedeUsarPremio(album({ premio: { estado: 'RESERVADO', pedidoId: 'p' } }))).toBe(false);
      expect(puedeUsarPremio(null)).toBe(false);
    });

    it('D-100: estima el descuento como el servidor (35 % con 1 unidad, 50 % de la más barata con 2 o más)', () => {
      expect(descuentoEstimado([{ precio: precio('19.99'), cantidad: 1 }]).aTexto()).toBe('7.00');
      expect(
        descuentoEstimado([
          { precio: precio('39.00'), cantidad: 1 },
          { precio: precio('19.50'), cantidad: 2 },
        ]).aTexto(),
      ).toBe('9.75');
      expect(descuentoEstimado([]).aTexto()).toBe('0.00');
      expect(textoPremio([{ precio: precio('1'), cantidad: 1 }])).toContain('35 %');
      expect(textoPremio([{ precio: precio('1'), cantidad: 2 }])).toContain('50 %');
    });
  });

  describe('consultar el álbum (D-101)', () => {
    it('con conexión lo trae y guarda una copia; sin conexión o con error usa la copia', async () => {
      const almacen = new AlmacenEnMemoria();
      const api = { consultar: vi.fn(async () => album({ fichas: 3 })) };
      const conectividad = new ConectividadFalsa(true);
      const gestion = new GestionFidelidad(api, almacen, conectividad);

      expect(await gestion.consultar('u1')).toEqual({ album: album({ fichas: 3 }), enLinea: true });
      expect(almacen.copias.get('u1')?.fichas).toBe(3);

      conectividad.conectado = false;
      expect(await gestion.consultar('u1')).toEqual({ album: album({ fichas: 3 }), enLinea: false });

      conectividad.conectado = true;
      api.consultar.mockRejectedValueOnce(new Error('500'));
      expect((await gestion.consultar('u1')).enLinea).toBe(false);
      // La copia es de cada cuenta: sin conexión, otra cuenta no ve este álbum.
      conectividad.conectado = false;
      expect((await gestion.consultar('otra')).album).toBeNull();
    });

    it('la copia vive en metadatos por cuenta y descarta datos dañados', async () => {
      const filas = new Map<string, string>();
      const base = {
        ejecutar: vi.fn(async (_sql: string, p: unknown[] = []) => {
          filas.set(p[0] as string, p[1] as string);
          return { cambios: 1, ultimoId: null };
        }),
        consultar: vi.fn(async (_sql: string, p: unknown[] = []) => {
          const valor = filas.get(p[0] as string);
          return valor === undefined ? [] : [{ valor }];
        }) as unknown as BaseDatosLocal['consultar'],
        ejecutarTransaccion: async () => undefined,
        iniciar: async () => undefined,
      } as unknown as BaseDatosLocal;
      const almacen = new AlmacenFidelidadSqlite(base);

      await almacen.guardar('u1', album({ fichas: 4 }));
      expect(filas.has(claveAlbum('u1'))).toBe(true);
      expect((await almacen.leer('u1'))?.fichas).toBe(4);
      filas.set(claveAlbum('u1'), '{roto');
      expect(await almacen.leer('u1')).toBeNull();
      filas.set(claveAlbum('u1'), JSON.stringify({ fichas: 99 }));
      expect(await almacen.leer('u1')).toBeNull();
    });
  });

  describe('pantallas', () => {
    function textoDe(valor: ReturnType<typeof album>, compacto = false): string {
      const fixture = TestBed.configureTestingModule({ providers: [provideRouter([])] }).createComponent(
        AlbumFidelidadComponent,
      );
      fixture.componentRef.setInput('album', valor);
      fixture.componentRef.setInput('compacto', compacto);
      fixture.detectChanges();
      const elemento = fixture.nativeElement as HTMLElement;
      const llenas = elemento.querySelectorAll('.album__ficha--llena').length;
      const texto = `${llenas}|${elemento.textContent ?? ''}|${elemento.querySelector('[data-prueba="ver-fidelidad"]') ? 'enlace' : ''}`;
      TestBed.resetTestingModule();
      return texto;
    }

    it('el álbum muestra las fichas llenas y el mensaje de cada caso', () => {
      expect(textoDe(album({ fichas: 3 }))).toMatch(/^3\|.*Te faltan 2 compras/);
      expect(textoDe(album({ fichas: 4 }))).toContain('Te falta 1 compra');
      expect(textoDe(album({ fichas: 0, premio: { estado: 'DISPONIBLE', pedidoId: null } }))).toContain('¡Tienes un premio!');
      expect(textoDe(album({ premio: { estado: 'RESERVADO', pedidoId: 'p' } }))).toContain('pedido en curso');
      expect(textoDe(album({ activo: false }))).toContain('pausó el programa');
      expect(textoDe(album(), true)).toMatch(/enlace$/);
    });

    it('«Mi fidelidad» carga el álbum; sin conexión avisa que es la copia guardada', async () => {
      const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_CORREO_VERIFICADO));
      await gestor.restaurar();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          MessageService,
          { provide: CONECTIVIDAD, useValue: new ConectividadFalsa(false) },
          { provide: GestorSesion, useValue: gestor },
          proveerFidelidadFalsa({ album: album({ fichas: 2 }), enLinea: false }),
        ],
      });
      const fixture = TestBed.createComponent(FidelidadPage);
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 0));
      fixture.detectChanges();
      const elemento = fixture.nativeElement as HTMLElement;
      expect(elemento.querySelector('[data-prueba="album-fidelidad"]')?.getAttribute('aria-label')).toContain('2 de 5');
      expect(elemento.textContent).toContain('Sin conexión');
      expect(elemento.textContent).toContain('35 %');
      expect(USUARIO).toBeTruthy();
    });
  });
});
