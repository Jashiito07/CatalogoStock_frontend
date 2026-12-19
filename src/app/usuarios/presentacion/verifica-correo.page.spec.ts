import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { CerrarSesion } from '../aplicacion/casos-uso/cerrar-sesion.caso-uso';
import { ConfirmarVerificacionCorreo } from '../aplicacion/casos-uso/confirmar-verificacion-correo.caso-uso';
import { SolicitarVerificacionCorreo } from '../aplicacion/casos-uso/solicitar-verificacion-correo.caso-uso';
import { GestorSesion } from '../aplicacion/gestor-sesion';
import { SESION_DE_PRUEBA } from '../pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../pruebas/dobles';
import { VerificaCorreoPage } from './verifica-correo.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('VerificaCorreoPage (D-84, D-50)', () => {
  let cerrar: ReturnType<typeof vi.fn>;
  let conectividad: ConectividadFalsa;

  async function abrir() {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_DE_PRUEBA));
    await gestor.restaurar();
    TestBed.overrideProvider(GestorSesion, { useValue: gestor });
    const fixture = TestBed.createComponent(VerificaCorreoPage);
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    cerrar = vi.fn(async () => undefined);
    conectividad = new ConectividadFalsa(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'inicio', children: [] },
          { path: 'bienvenida', children: [] },
        ]),
        MessageService,
        { provide: GestorSesion, useValue: null },
        { provide: CONECTIVIDAD, useValue: conectividad },
        { provide: CerrarSesion, useValue: { ejecutar: cerrar } },
        { provide: SolicitarVerificacionCorreo, useValue: { ejecutar: vi.fn(async () => undefined) } },
        { provide: ConfirmarVerificacionCorreo, useValue: { ejecutar: vi.fn(async () => undefined) } },
      ],
    });
  });

  it('explica por qué y muestra el correo de la cuenta con «Enviar código»', async () => {
    const { elemento } = await abrir();

    expect(elemento.querySelector('h1')?.textContent).toContain('Verifica tu correo');
    expect(elemento.textContent).toContain('maria.zambrano@correo.com');
    expect(elemento.querySelector('#verificar-enviar')).not.toBeNull();
  });

  it('sin conexión avisa que hace falta internet', async () => {
    conectividad.conectado = false;
    const { elemento } = await abrir();

    expect(elemento.textContent).toContain('Necesitas conexión a internet para recibir y confirmar el código.');
  });

  it('al verificar el correo sigue al inicio', async () => {
    const { fixture } = await abrir();

    await (fixture.componentInstance as unknown as { alVerificar(): Promise<void> }).alVerificar();

    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('«Cerrar sesión» cierra la sesión y vuelve a la bienvenida', async () => {
    const { elemento } = await abrir();

    elemento.querySelector<HTMLButtonElement>('#verifica-correo-salir')?.click();
    await esperar();
    await esperar();

    expect(cerrar).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/bienvenida');
  });
});
