import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { CLASE_TEMA_OSCURO, ServicioTema } from '../../compartido/presentacion/tema/servicio-tema';
import { ActualizarMisDatos } from '../aplicacion/casos-uso/actualizar-mis-datos.caso-uso';
import { EliminarMiCuenta } from '../aplicacion/casos-uso/eliminar-mi-cuenta.caso-uso';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { ActualizarUsuarioActual } from '../aplicacion/casos-uso/actualizar-usuario-actual.caso-uso';
import { CerrarSesion } from '../aplicacion/casos-uso/cerrar-sesion.caso-uso';
import { GestorSesion } from '../aplicacion/gestor-sesion';
import { Sesion } from '../dominio/sesion';
import { ConfirmarVerificacionCorreo } from '../aplicacion/casos-uso/confirmar-verificacion-correo.caso-uso';
import { SolicitarVerificacionCorreo } from '../aplicacion/casos-uso/solicitar-verificacion-correo.caso-uso';
import { SESION_CON_GOOGLE, SESION_CORREO_VERIFICADO, SESION_DE_PRUEBA } from '../pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../pruebas/dobles';
import { CuentaPage } from './cuenta.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('CuentaPage (RF-USU-05, N2, D-10)', () => {
  let conectividad: ConectividadFalsa;
  let actualizar: ReturnType<typeof vi.fn>;
  let cerrar: ReturnType<typeof vi.fn>;
  let guardarDatos: ReturnType<typeof vi.fn>;
  let eliminar: ReturnType<typeof vi.fn>;
  let solicitarCodigo: ReturnType<typeof vi.fn>;
  let eliminarConCodigo: ReturnType<typeof vi.fn>;

  async function abrir(sesion: Sesion = SESION_DE_PRUEBA) {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(sesion));
    await gestor.restaurar();
    TestBed.overrideProvider(GestorSesion, { useValue: gestor });
    const fixture = TestBed.createComponent(CuentaPage);
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
    return { fixture, elemento: fixture.nativeElement as HTMLElement, gestor };
  }

  beforeEach(() => {
    conectividad = new ConectividadFalsa(true);
    actualizar = vi.fn(async () => SESION_DE_PRUEBA.usuario);
    cerrar = vi.fn(async () => undefined);
    guardarDatos = vi.fn(async () => SESION_DE_PRUEBA.usuario);
    eliminar = vi.fn(async () => undefined);
    solicitarCodigo = vi.fn(async () => undefined);
    eliminarConCodigo = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'bienvenida', children: [] }]),
        MessageService,
        { provide: GestorSesion, useValue: null },
        { provide: CONECTIVIDAD, useValue: conectividad },
        { provide: ActualizarUsuarioActual, useValue: { ejecutar: actualizar } },
        { provide: ActualizarMisDatos, useValue: { ejecutar: guardarDatos } },
        {
          provide: EliminarMiCuenta,
          useValue: { ejecutar: eliminar, solicitarCodigo, ejecutarConCodigo: eliminarConCodigo },
        },
        { provide: CerrarSesion, useValue: { ejecutar: cerrar } },
        { provide: SolicitarVerificacionCorreo, useValue: { ejecutar: vi.fn() } },
        { provide: ConfirmarVerificacionCorreo, useValue: { ejecutar: vi.fn() } },
      ],
    });
  });

  it('D-73: muestra cuántos días le quedan para verificar el correo antes de que la cuenta se elimine', async () => {
    const limite = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 - 60_000).toISOString();
    actualizar.mockResolvedValue({ ...SESION_DE_PRUEBA.usuario, verificarCorreoAntesDe: limite });
    const { elemento } = await abrir({
      ...SESION_DE_PRUEBA,
      usuario: { ...SESION_DE_PRUEBA.usuario, verificarCorreoAntesDe: limite },
    });

    expect(elemento.textContent).toContain('Te quedan 10 días para verificar tu correo.');
    expect(elemento.textContent).toContain('tu cuenta se eliminará automáticamente');
  });

  it('D-71: «Editar» abre el diálogo con nombre y celular, guarda y avisa con un toast', async () => {
    const { fixture, elemento } = await abrir();
    const editar = Array.from(elemento.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Editar'),
    );
    editar?.click();
    fixture.detectChanges();
    await esperar();

    const nombre = document.body.querySelector<HTMLInputElement>('#datos-nombre');
    expect(nombre?.value).toBe(SESION_DE_PRUEBA.usuario.nombre);
    expect(document.body.textContent).toContain('Tu correo es tu usuario para ingresar');
    const avisos = vi.spyOn(TestBed.inject(MessageService), 'add');
    nombre!.value = 'Ana Pérez';
    nombre!.dispatchEvent(new Event('input'));
    document.body.querySelector<HTMLFormElement>('p-dialog form, .p-dialog form')?.dispatchEvent(
      new Event('submit'),
    );
    await esperar();

    expect(guardarDatos).toHaveBeenCalledWith({
      nombre: 'Ana Pérez',
      telefono: SESION_DE_PRUEBA.usuario.telefono,
    });
    expect(avisos).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Datos actualizados' }),
    );
  });

  it('RF-USU-05: mientras correoVerificadoEn sea null muestra «Verifica tu correo» con «Enviar código»', async () => {
    const { elemento } = await abrir();

    const aviso = elemento.querySelector('app-verificar-correo');
    expect(aviso?.textContent).toContain('Verifica tu correo');
    expect(aviso?.textContent).toContain('maria.zambrano@correo.com');
    expect(aviso?.querySelector('#verificar-enviar')?.textContent).toContain('Enviar código');
  });

  it('RF-USU-05: el aviso desaparece cuando el correo queda verificado', async () => {
    const { fixture, elemento, gestor } = await abrir();

    await gestor.actualizarUsuario(SESION_CORREO_VERIFICADO.usuario);
    fixture.detectChanges();

    expect(elemento.querySelector('app-verificar-correo')).toBeNull();
  });

  it('RF-USU-05 / RNF-06: sin conexión el aviso no bloquea y explica que se necesita conexión', async () => {
    conectividad.conectado = false;
    const { elemento } = await abrir();

    const aviso = elemento.querySelector('app-verificar-correo');
    expect(aviso?.textContent).toContain('Necesitas conexión para verificar tu correo.');
    expect(aviso?.querySelector('#verificar-enviar')).toBeNull();
    expect(elemento.textContent).toContain('Cambiar mi clave');
  });

  it('muestra el perfil del Cliente (nombre, iniciales y correo) y el botón de cerrar sesión', async () => {
    const { elemento } = await abrir();

    expect(elemento.querySelector('h1')?.textContent).toContain('Cuenta');
    expect(elemento.querySelector('.cuenta__nombre')?.textContent).toContain('María Zambrano');
    expect(elemento.querySelector('p-avatar')?.textContent).toContain('MZ');
    expect(elemento.textContent).toContain('maria.zambrano@correo.com');
    expect(elemento.textContent).toContain('Cerrar sesión');
    expect(actualizar).toHaveBeenCalled();
  });

  it('RF-USU-05: «Datos» marca el correo como «Sin verificar» y, verificado, como «Verificado»', async () => {
    const { fixture, elemento, gestor } = await abrir();
    expect(elemento.querySelector('.cuenta__datos')?.textContent).toContain('Sin verificar');

    await gestor.actualizarUsuario(SESION_CORREO_VERIFICADO.usuario);
    fixture.detectChanges();

    const datos = elemento.querySelector('.cuenta__datos')?.textContent ?? '';
    expect(datos).toContain('Verificado');
    expect(datos).not.toContain('Sin verificar');
  });

  it('RF-USU-05: ofrece «Cambiar mi clave»', async () => {
    const { elemento } = await abrir();

    const enlace = Array.from(elemento.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Cambiar mi clave'),
    );
    expect(enlace?.getAttribute('href')).toBe('/cambiar-clave');
  });

  it('rediseño: muestra la barra inferior con las 6 pestañas activas, incluidos Carrito y Guardados (F5)', async () => {
    const { elemento } = await abrir();

    const barra = elemento.querySelector('app-barra-pestanas');
    expect(barra?.querySelectorAll('.barra__pestana')).toHaveLength(6);
    expect(barra?.querySelectorAll('button[disabled]')).toHaveLength(0);
    expect(barra?.textContent).not.toContain('Próximamente');
  });

  it('RF-USU-07: enlaza la política de privacidad, los términos y la eliminación web', async () => {
    const { elemento } = await abrir();

    const destinos = Array.from(elemento.querySelectorAll('app-enlaces-politicas a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(destinos).toEqual([
      'http://localhost:3000/politicas/privacidad',
      'http://localhost:3000/politicas/terminos',
      'http://localhost:3000/politicas/eliminar-cuenta',
    ]);
  });

  async function confirmarEliminacion(fixture: { detectChanges(): void }, clave: string): Promise<void> {
    const boton = document.body.querySelector<HTMLButtonElement>('[data-prueba="eliminar-cuenta"]');
    boton?.click();
    fixture.detectChanges();
    await esperar();
    const entrada = document.body.querySelector<HTMLInputElement>('#eliminar-clave');
    entrada!.value = clave;
    entrada!.dispatchEvent(new Event('input'));
    document.body.querySelector<HTMLButtonElement>('[data-prueba="confirmar-eliminar"]')?.click();
    await esperar();
    await esperar();
    fixture.detectChanges();
  }

  it('RF-USU-06: «Eliminar mi cuenta» pide la clave, elimina y vuelve a la bienvenida con un aviso', async () => {
    const { fixture } = await abrir();
    const avisos = vi.spyOn(TestBed.inject(MessageService), 'add');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    await confirmarEliminacion(fixture, 'Catalogo2026');

    expect(document.body.textContent).toContain('Esta acción no se puede deshacer.');
    expect(eliminar).toHaveBeenCalledWith('Catalogo2026');
    expect(avisos).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Cuenta eliminada' }));
    expect(navegar).toHaveBeenCalledWith('/bienvenida', { replaceUrl: true });
  });

  it('RF-USU-06: con la clave incorrecta lo dice bajo el campo y no sale de Cuenta', async () => {
    eliminar.mockRejectedValue(new ErrorApi(422, 'CLAVE_ACTUAL_INCORRECTA', 'x'));
    const { fixture } = await abrir();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    await confirmarEliminacion(fixture, 'Mala2026');

    expect(document.body.textContent).toContain('La clave no es correcta.');
    expect(navegar).not.toHaveBeenCalledWith('/bienvenida', { replaceUrl: true });
  });

  async function pulsarEnDialogo(fixture: { detectChanges(): void }, selector: string): Promise<void> {
    document.body.querySelector<HTMLButtonElement>(selector)?.click();
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
  }

  it('D-178: una cuenta de Google se elimina con un código al correo, sin clave', async () => {
    const { fixture, elemento } = await abrir(SESION_CON_GOOGLE);
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    expect(elemento.textContent).toContain('Crear o cambiar mi clave');

    await pulsarEnDialogo(fixture, '[data-prueba="eliminar-cuenta"]');
    expect(document.body.querySelector('#eliminar-clave')).toBeNull();
    const confirmar = () =>
      document.body.querySelector<HTMLButtonElement>('[data-prueba="confirmar-eliminar"]');
    // Sin pedir el código no se puede eliminar.
    expect(confirmar()?.disabled).toBe(true);

    await pulsarEnDialogo(fixture, '#eliminar-enviar-codigo');
    expect(solicitarCodigo).toHaveBeenCalledTimes(1);
    const entrada = document.body.querySelector<HTMLInputElement>('#eliminar-codigo');
    entrada!.value = '482913';
    entrada!.dispatchEvent(new Event('input'));
    await pulsarEnDialogo(fixture, '[data-prueba="confirmar-eliminar"]');
    await esperar();

    expect(eliminarConCodigo).toHaveBeenCalledWith('482913');
    expect(eliminar).not.toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith('/bienvenida', { replaceUrl: true });
  });

  it('D-178: con el código incorrecto lo dice, cuenta el intento y no sale de Cuenta', async () => {
    eliminarConCodigo.mockRejectedValue(new ErrorApi(422, 'CODIGO_INVALIDO', 'x'));
    const { fixture } = await abrir(SESION_CON_GOOGLE);
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    await pulsarEnDialogo(fixture, '[data-prueba="eliminar-cuenta"]');
    await pulsarEnDialogo(fixture, '#eliminar-enviar-codigo');
    await pulsarEnDialogo(fixture, '[data-prueba="confirmar-eliminar"]');
    await esperar();
    fixture.detectChanges();

    expect(document.body.textContent).toContain('Intento 1 de 5.');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('D-178: quien tiene clave puede cambiar al código', async () => {
    const { fixture } = await abrir(SESION_CORREO_VERIFICADO);
    await pulsarEnDialogo(fixture, '[data-prueba="eliminar-cuenta"]');
    expect(document.body.querySelector('#eliminar-clave')).not.toBeNull();
    await pulsarEnDialogo(fixture, '#eliminar-cambiar-modo');
    expect(document.body.querySelector('#eliminar-enviar-codigo')).not.toBeNull();
  });

  it('D-178: sin el correo verificado no se ofrece el código (no llegaría)', async () => {
    const { fixture } = await abrir();
    await pulsarEnDialogo(fixture, '[data-prueba="eliminar-cuenta"]');

    expect(document.body.querySelector('#eliminar-clave')).not.toBeNull();
    expect(document.body.querySelector('#eliminar-cambiar-modo')).toBeNull();
  });

  it('N2: ofrece el selector Tema (Automático / Claro / Oscuro) y aplica la opción elegida', async () => {
    const { fixture, elemento } = await abrir();
    const tema = TestBed.inject(ServicioTema);

    const opciones = Array.from(elemento.querySelectorAll<HTMLElement>('p-selectbutton p-togglebutton'));
    expect(opciones.map((o) => o.textContent?.trim())).toEqual(['Automático', 'Claro', 'Oscuro']);
    expect(tema.preferencia()).toBe('automatico');

    const oscuro = opciones.find((o) => o.textContent?.trim() === 'Oscuro');
    oscuro?.click();
    fixture.detectChanges();
    await esperar();

    expect(tema.preferencia()).toBe('oscuro');
    expect(document.documentElement.classList.contains(CLASE_TEMA_OSCURO)).toBe(true);
    TestBed.inject(ServicioTema).ngOnDestroy();
    document.documentElement.classList.remove(CLASE_TEMA_OSCURO);
  });

  it('D-10 / RN-07: sin conexión avisa que los datos guardados no son definitivos', async () => {
    conectividad.conectado = false;
    const { elemento } = await abrir();

    expect(elemento.textContent).toContain('Sin conexión');
    expect(elemento.textContent).toContain('no definitivos');
  });

  it('al recuperar la conexión refresca los datos (y renueva la sesión si hace falta)', async () => {
    conectividad.conectado = false;
    const { fixture, elemento } = await abrir();
    actualizar.mockClear();

    conectividad.cambiar(true);
    await esperar();
    fixture.detectChanges();

    expect(actualizar).toHaveBeenCalledTimes(1);
    expect(elemento.textContent).not.toContain('no definitivos');
  });

  it('muestra el nombre actualizado cuando cambia la sesión', async () => {
    const { fixture, elemento, gestor } = await abrir();

    await gestor.actualizarUsuario({ ...SESION_DE_PRUEBA.usuario, nombre: 'Ana Pérez' });
    fixture.detectChanges();

    expect(elemento.querySelector('.cuenta__nombre')?.textContent).toContain('Ana Pérez');
  });

  it('pide confirmación y, al aceptar, cierra la sesión y vuelve a la bienvenida', async () => {
    const { fixture, elemento } = await abrir();
    const confirmacion = fixture.debugElement.injector.get(ConfirmationService);
    let pedida: Confirmation | undefined;
    vi.spyOn(confirmacion, 'confirm').mockImplementation((c: Confirmation) => {
      pedida = c;
      return confirmacion;
    });

    const boton = Array.from(elemento.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Cerrar sesión'),
    );
    boton?.click();

    expect(pedida?.header).toBe('¿Cerrar sesión?');
    expect(cerrar).not.toHaveBeenCalled();
    pedida?.accept?.();
    await esperar();
    await esperar();

    expect(cerrar).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).url).toBe('/bienvenida');
  });
});
