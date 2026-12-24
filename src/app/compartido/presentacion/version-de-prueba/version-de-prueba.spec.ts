import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { environment as produccionAndroid } from '../../../../environments/environment';
import { environment as produccionWeb } from '../../../../environments/environment.web';
import { AvisoSinPagosComponent } from './aviso-sin-pagos.component';
import { FranjaPruebaComponent } from './franja-prueba.component';
import { VERSION_DE_PRUEBA } from './version-de-prueba';

describe('Versión de prueba (D-208)', () => {
  function texto(componente: Type<unknown>, activa: boolean): string {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: VERSION_DE_PRUEBA, useValue: activa }] });
    const fixture = TestBed.createComponent(componente);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent?.trim() ?? '';
  }

  it('encendida, la franja y el aviso piden no hacer pagos', () => {
    expect(texto(FranjaPruebaComponent, true)).toContain('no hagas pagos reales');
    expect(texto(AvisoSinPagosComponent, true)).toContain('No transfieras dinero');
  });

  it('apagada, no muestra nada', () => {
    expect(texto(FranjaPruebaComponent, false)).toBe('');
    expect(texto(AvisoSinPagosComponent, false)).toBe('');
  });

  it('solo la app web publicada la enciende', () => {
    expect(produccionWeb.versionDePrueba).toBe(true);
    expect(produccionAndroid.versionDePrueba).toBeUndefined();
  });
});
