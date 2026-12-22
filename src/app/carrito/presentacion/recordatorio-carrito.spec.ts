import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { REPOSITORIO_CARRITO } from '../carrito.tokens';
import { RepositorioCarritoEnMemoria } from '../pruebas/dobles';
import { CarritoEnPantalla } from './carrito-en-pantalla';
import { RecordatorioCarritoComponent } from './recordatorio-carrito.component';

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

describe('Recordatorio del carrito en Inicio (D-180)', () => {
  async function montar(horas: number, silenciadoHace: number | null = null) {
    TestBed.resetTestingModule();
    const repositorio = new RepositorioCarritoEnMemoria();
    repositorio.cambio = hace(horas);
    if (silenciadoHace !== null) repositorio.silencios.set('u-1', hace(silenciadoHace));
    const contador = signal(2);
    const lineas = signal<unknown[]>([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: REPOSITORIO_CARRITO, useValue: repositorio },
        { provide: CarritoEnPantalla, useValue: { contador, lineas, encargos: signal([]) } },
        { provide: GestorSesion, useValue: { actual: () => ({ usuario: { id: 'u-1' } }) } },
      ],
    });
    const fixture = TestBed.createComponent(RecordatorioCarritoComponent);
    const raiz = fixture.nativeElement as HTMLElement;
    const refrescar = async () => {
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 0));
      fixture.detectChanges();
    };
    await refrescar();
    return { raiz, repositorio, contador, lineas, refrescar };
  }

  it('recuerda los productos olvidados, lleva al carrito y a la ayuda', async () => {
    const { raiz } = await montar(50);
    expect(raiz.textContent).toContain('Tienes 2 productos en tu carrito desde hace 2 días.');
    expect(raiz.querySelector('#recordatorio-ver')?.getAttribute('href')).toBe('/carrito');
    expect(raiz.querySelector('#recordatorio-ayuda')?.getAttribute('href')).toBe('/preguntar');
  });

  it('no molesta con un carrito reciente ni durante el día siguiente a «Ahora no»', async () => {
    expect((await montar(1)).raiz.textContent?.trim()).toBe('');
    expect((await montar(50, 5)).raiz.textContent?.trim()).toBe('');
    expect((await montar(50, 25)).raiz.textContent).toContain('¿Todo bien');
  });

  it('«Ahora no» lo oculta y lo recuerda en el celular', async () => {
    const { raiz, repositorio, refrescar } = await montar(50);
    raiz.querySelector<HTMLButtonElement>('#recordatorio-ahora-no')!.click();
    await refrescar();
    expect(raiz.textContent?.trim()).toBe('');
    expect(repositorio.silencios.has('u-1')).toBe(true);
  });

  it('se va al vaciar el carrito y al volver a usarlo', async () => {
    const { raiz, repositorio, contador, lineas, refrescar } = await montar(50);
    contador.set(0);
    await refrescar();
    expect(raiz.textContent?.trim()).toBe('');
    contador.set(3);
    repositorio.cambio = hace(0);
    lineas.set([{}]);
    await refrescar();
    expect(raiz.textContent?.trim()).toBe('');
  });
});
