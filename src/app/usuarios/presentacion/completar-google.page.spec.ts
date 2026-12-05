import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../compartido/dominio/error-api';
import { ConsultarAvisoPrivacidad } from '../aplicacion/casos-uso/consultar-aviso-privacidad.caso-uso';
import { IngresarConGoogle } from '../aplicacion/casos-uso/ingresar-con-google.caso-uso';
import { SESION_CORREO_VERIFICADO } from '../pruebas/datos-de-prueba';
import { AVISO_DE_PRUEBA } from '../pruebas/dobles';
import { CompletarGooglePage } from './completar-google.page';
import { RegistroGoogleEnCurso } from './registro-google-en-curso';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));
const PENDIENTE = { idToken: 'token-google', nombre: 'Ana Google', correo: 'ana.google@gmail.com' };

describe('CompletarGooglePage (D-83, D-72, D-85, RNF-16)', () => {
  let completar: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<CompletarGooglePage>;
  let elemento: HTMLElement;

  async function estabilizar(): Promise<void> {
    await esperar();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function abrir(pendiente: typeof PENDIENTE | null = PENDIENTE): Promise<void> {
    TestBed.inject(RegistroGoogleEnCurso).pendiente.set(pendiente);
    fixture = TestBed.createComponent(CompletarGooglePage);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await estabilizar();
  }

  function llenar(): void {
    const telefono = elemento.querySelector<HTMLInputElement>('#completar-telefono');
    if (!telefono) throw new Error('No existe #completar-telefono');
    telefono.value = '0997654321';
    telefono.dispatchEvent(new Event('input'));
    (
      fixture.componentInstance as unknown as {
        formulario: { controls: { fechaNacimiento: { setValue(valor: string): void } } };
      }
    ).formulario.controls.fechaNacimiento.setValue('10/04/1995');
    elemento.querySelector<HTMLInputElement>('#completar-mayoria-edad')?.click();
    elemento.querySelector<HTMLInputElement>('#completar-privacidad')?.click();
    fixture.detectChanges();
  }

  async function enviar(): Promise<void> {
    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await estabilizar();
    await estabilizar();
  }

  beforeEach(() => {
    completar = vi.fn(async () => SESION_CORREO_VERIFICADO);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'inicio', children: [] },
          { path: 'ingreso', children: [] },
          { path: 'privacidad', children: [] },
          { path: 'terminos', children: [] },
        ]),
        MessageService,
        { provide: IngresarConGoogle, useValue: { disponible: true, completar } },
        {
          provide: ConsultarAvisoPrivacidad,
          useValue: { ejecutar: vi.fn(async () => ({ aviso: AVISO_DE_PRUEBA, desdeCache: false })) },
        },
      ],
    });
  });

  it('sin una cuenta de Google pendiente vuelve al ingreso', async () => {
    await abrir(null);
    expect(TestBed.inject(Router).url).toBe('/ingreso');
  });

  it('muestra el correo de Google y el nombre prellenado', async () => {
    await abrir();
    expect(elemento.textContent).toContain('ana.google@gmail.com');
    expect(elemento.querySelector<HTMLInputElement>('#completar-nombre')?.value).toBe('Ana Google');
  });

  it('exige celular, fecha, la declaración de mayoría de edad y el aviso', async () => {
    await abrir();

    await enviar();

    const texto = elemento.textContent ?? '';
    expect(texto).toContain('Ingrese un celular de Ecuador válido');
    expect(texto).toContain('Ingresa tu fecha de nacimiento.');
    expect(texto).toContain('Confirma que eres mayor de 18 años y que tus datos son verdaderos.');
    expect(texto).toContain('Debe aceptar el aviso de privacidad');
    expect(completar).not.toHaveBeenCalled();
  });

  it('con los datos completos crea la cuenta, limpia lo pendiente y entra al inicio', async () => {
    await abrir();
    llenar();

    await enviar();

    expect(completar).toHaveBeenCalledWith(
      PENDIENTE,
      {
        nombre: 'Ana Google',
        telefono: '0997654321',
        fechaNacimiento: '1995-04-10',
        declaraMayorEdad: true,
        aceptaPrivacidad: true,
      },
      AVISO_DE_PRUEBA.version,
    );
    expect(TestBed.inject(RegistroGoogleEnCurso).pendiente()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('si el comprobante de Google venció, lo explica y obliga a empezar de nuevo', async () => {
    completar.mockRejectedValue(new ErrorApi(401, 'TOKEN_GOOGLE_INVALIDO', 'x'));
    await abrir();
    llenar();

    await enviar();

    expect(elemento.textContent).toContain('No pudimos comprobar tu cuenta de Google.');
    expect(TestBed.inject(RegistroGoogleEnCurso).pendiente()).toBeNull();
  });
});
