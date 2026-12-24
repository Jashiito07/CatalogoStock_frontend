import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../compartido/dominio/error-api';
import { IngresarConGoogle } from '../aplicacion/casos-uso/ingresar-con-google.caso-uso';
import { ErrorGoogleCancelado, ErrorGoogleNoDisponible } from '../dominio/errores';
import { MENSAJES_ERROR } from '../dominio/mensajes-error';
import { SESION_CORREO_VERIFICADO } from '../pruebas/datos-de-prueba';
import { BotonGoogleComponent, MOSTRAR_DETALLE_TECNICO } from './boton-google.component';
import { RegistroGoogleEnCurso } from './registro-google-en-curso';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('BotonGoogleComponent (D-83)', () => {
  let ejecutar: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<BotonGoogleComponent>;
  let elemento: HTMLElement;

  function abrir(disponible = true, mostrarDetalle = false, vuelveDeGoogle = false): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'inicio', children: [] },
          { path: 'completar-registro', children: [] },
          { path: 'ingreso', children: [] },
        ]),
        MessageService,
        { provide: IngresarConGoogle, useValue: { disponible, vuelveDeGoogle, ejecutar } },
        { provide: MOSTRAR_DETALLE_TECNICO, useValue: mostrarDetalle },
      ],
    });
    fixture = TestBed.createComponent(BotonGoogleComponent);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function pulsar(): Promise<void> {
    elemento.querySelector<HTMLButtonElement>('#continuar-con-google')?.click();
    await esperar();
    await esperar();
    fixture.detectChanges();
  }

  beforeEach(() => {
    ejecutar = vi.fn(async () => ({ tipo: 'sesion', sesion: SESION_CORREO_VERIFICADO }));
  });

  it('en la web (sin Google disponible) no muestra el botón', () => {
    abrir(false);
    expect(elemento.querySelector('#continuar-con-google')).toBeNull();
  });

  it('en Android muestra «Continuar con Google»', () => {
    abrir();
    expect(elemento.querySelector('#continuar-con-google')?.textContent).toContain('Continuar con Google');
  });

  it('cuenta existente: saluda y entra al inicio', async () => {
    abrir();
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: '¡Hola, María!' }));
    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('D-207: al volver de Google termina el ingreso solo, sin otro toque', async () => {
    abrir(true, false, true);
    await esperar();
    await esperar();

    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/inicio');
  });

  it('cuenta nueva: guarda lo pendiente en memoria y va a completar el registro', async () => {
    const pendiente = { idToken: 't', nombre: 'Ana Google', correo: 'ana@gmail.com' };
    ejecutar.mockResolvedValue({ tipo: 'completar', pendiente });
    abrir();

    await pulsar();

    expect(TestBed.inject(RegistroGoogleEnCurso).pendiente()).toEqual(pendiente);
    expect(TestBed.inject(Router).url).toBe('/completar-registro');
  });

  it('D-183: con clave propia lleva al ingreso con el correo listo, sin error', async () => {
    ejecutar.mockResolvedValue({ tipo: 'clavePropia', correo: 'ana@gmail.com' });
    abrir();
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(TestBed.inject(RegistroGoogleEnCurso).correoConClave()).toBe('ana@gmail.com');
    expect(TestBed.inject(Router).url).toBe('/ingreso?motivo=clave-propia');
    expect(aviso).not.toHaveBeenCalled();
  });

  it('si la persona cierra Google no muestra ningún error', async () => {
    ejecutar.mockRejectedValue(new ErrorGoogleCancelado());
    abrir();
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(aviso).not.toHaveBeenCalled();
  });

  it('la cuenta del vendedor recibe un aviso claro', async () => {
    ejecutar.mockRejectedValue(new ErrorApi(403, 'NO_AUTORIZADO', 'x'));
    abrir();
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(aviso).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: MENSAJES_ERROR.vendedorConGoogle }),
    );
  });

  it('en las compilaciones de prueba agrega el motivo técnico; en publicación, no', async () => {
    ejecutar.mockRejectedValue(new ErrorGoogleNoDisponible('[28444] Developer console is not set up correctly'));
    abrir(true, true);
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(aviso).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: `${MENSAJES_ERROR.googleNoDisponible} (Detalle técnico: [28444] Developer console is not set up correctly)`,
      }),
    );
  });

  it('sin el modo de prueba muestra solo el mensaje en español', async () => {
    ejecutar.mockRejectedValue(new ErrorGoogleNoDisponible('[28444] Developer console'));
    abrir();
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    await pulsar();

    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ detail: MENSAJES_ERROR.googleNoDisponible }));
  });
});
