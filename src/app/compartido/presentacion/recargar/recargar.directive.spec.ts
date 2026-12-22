import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { describe, expect, it, vi } from 'vitest';

import { CONECTIVIDAD } from '../../compartido.providers';
import { RecargarDirective } from './recargar.directive';

@Component({
  imports: [RecargarDirective],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: '<ion-refresher [appRecargar]="accion"></ion-refresher>',
})
class PantallaDePrueba {
  accion: () => Promise<boolean> = async () => true;
}

describe('RecargarDirective (D-176)', () => {
  const avisos = { add: vi.fn() };

  async function deslizar(accion: () => Promise<boolean>, conectado = true) {
    avisos.add.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: MessageService, useValue: avisos },
        { provide: CONECTIVIDAD, useValue: { estaConectado: async () => conectado } },
      ],
    });
    const pantalla = TestBed.createComponent(PantallaDePrueba);
    pantalla.componentInstance.accion = accion;
    pantalla.detectChanges();
    const refresco = (pantalla.nativeElement as HTMLElement).querySelector('ion-refresher') as HTMLElement & {
      complete: () => Promise<void>;
    };
    refresco.complete = vi.fn(async () => undefined);
    refresco.dispatchEvent(new CustomEvent('ionRefresh'));
    return refresco;
  }

  it('recarga la pantalla y cierra la señal cuando terminan los datos', async () => {
    let terminar: (ok: boolean) => void = () => undefined;
    const accion = vi.fn(() => new Promise<boolean>((resolver) => (terminar = resolver)));
    const refresco = await deslizar(accion);
    await vi.waitFor(() => expect(accion).toHaveBeenCalledOnce());
    expect(refresco.complete).not.toHaveBeenCalled();
    terminar(true);
    await vi.waitFor(() => expect(avisos.add).toHaveBeenCalledOnce(), { timeout: 3000 });
    expect(refresco.complete).toHaveBeenCalledOnce();
    expect(avisos.add.mock.calls[0][0]).toMatchObject({ severity: 'success', summary: 'Página actualizada' });
  });

  it.each([
    ['sin conexión', () => Promise.resolve(true), false, 'Sin conexión'],
    ['si la acción falla', () => Promise.reject(new Error('500')), true, 'No pudimos actualizar'],
    ['si los datos no llegaron', () => Promise.resolve(false), true, 'No pudimos actualizar'],
  ] as const)('%s cierra la señal y no dice que se actualizó', async (_caso, accion, conectado, aviso) => {
    const refresco = await deslizar(accion, conectado);
    await vi.waitFor(() => expect(avisos.add).toHaveBeenCalledOnce(), { timeout: 3000 });
    expect(refresco.complete).toHaveBeenCalledOnce();
    expect(avisos.add.mock.calls[0][0]).toMatchObject({ summary: aviso });
  });
});
