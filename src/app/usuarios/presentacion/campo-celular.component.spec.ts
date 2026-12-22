import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Select } from 'primeng/select';

import { CampoCelularComponent } from './campo-celular.component';

@Component({
  imports: [ReactiveFormsModule, CampoCelularComponent],
  template: `<app-campo-celular idCampo="celular" [formControl]="control" [invalid]="malo()" />`,
})
class PaginaDePrueba {
  readonly control = new FormControl('', { nonNullable: true });
  readonly malo = signal(false);
}

describe('CampoCelularComponent (D-190)', { timeout: 30000 }, () => {
  async function abrir(valor = '') {
    const fixture = TestBed.createComponent(PaginaDePrueba);
    const { control } = fixture.componentInstance;
    control.setValue(valor);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const campo = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#celular');
    if (!campo) throw new Error('No existe #celular');
    const select = fixture.debugElement.query(By.directive(Select)).componentInstance as Select;
    const refrescar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const escribir = async (texto: string) => {
      campo.value = texto;
      campo.dispatchEvent(new Event('input'));
      await refrescar();
    };
    const elegir = async (iso: string) => {
      select.updateModel(iso);
      await refrescar();
    };
    const pais = () => (fixture.nativeElement as HTMLElement).querySelector('p-select')?.textContent ?? '';
    return { control, campo, escribir, elegir, pais };
  }

  it('empieza en Ecuador y entrega el número internacional', async () => {
    const { control, escribir, pais } = await abrir();
    expect(pais()).toContain('+593');
    await escribir('0991234567');
    expect(control.value).toBe('+593991234567');
    await escribir('');
    expect(control.value).toBe('');
  });

  it('al cambiar de país conserva el número y cambia el código', async () => {
    const { control, escribir, elegir, pais } = await abrir();
    await escribir('612345678');
    await elegir('ES');
    expect(control.value).toBe('+34612345678');
    expect(pais()).toContain('+34');
  });

  it('si pega un número con «+», elige el país solo', async () => {
    const { control, campo, escribir, pais } = await abrir();
    await escribir('+57 300 123 4567');
    expect(pais()).toContain('+57');
    expect(campo.value).toBe('3001234567');
    expect(control.value).toBe('+573001234567');
  });

  it('muestra separado el celular que ya estaba guardado', async () => {
    const { campo, pais } = await abrir('+393331234567');
    expect(pais()).toContain('+39');
    expect(campo.value).toBe('3331234567');
  });
});
