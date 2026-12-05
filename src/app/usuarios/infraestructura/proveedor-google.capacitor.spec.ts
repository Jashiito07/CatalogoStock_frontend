import { TestBed } from '@angular/core/testing';

import { ErrorGoogleCancelado, ErrorGoogleNoDisponible } from '../dominio/errores';
import {
  ES_ANDROID_GOOGLE,
  ID_CLIENTE_WEB_GOOGLE,
  PLUGIN_INICIO_SOCIAL,
  PluginInicioSocial,
  ProveedorGoogleCapacitor,
} from './proveedor-google.capacitor';

const ID_WEB = '139012365246-ejemplo.apps.googleusercontent.com';

function crearPlugin(login: PluginInicioSocial['login']) {
  return {
    initialize: vi.fn<PluginInicioSocial['initialize']>(async () => undefined),
    login: vi.fn(login),
  };
}

function preparar(
  plugin: ReturnType<typeof crearPlugin>,
  { android = true, idCliente = ID_WEB as string | null } = {},
) {
  const cargar = vi.fn(async () => plugin as PluginInicioSocial);
  TestBed.configureTestingModule({
    providers: [
      { provide: ES_ANDROID_GOOGLE, useValue: android },
      { provide: ID_CLIENTE_WEB_GOOGLE, useValue: idCliente },
      { provide: PLUGIN_INICIO_SOCIAL, useValue: cargar },
    ],
  });
  return { proveedor: TestBed.inject(ProveedorGoogleCapacitor), cargar };
}

describe('ProveedorGoogleCapacitor (D-83)', () => {
  it('en Android con el ID web inicializa una vez con ese ID y devuelve el idToken', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 'token-de-google' } }));
    const { proveedor, cargar } = preparar(plugin);

    expect(proveedor.disponible).toBe(true);
    expect(await proveedor.obtenerIdToken()).toBe('token-de-google');
    expect(await proveedor.obtenerIdToken()).toBe('token-de-google');

    expect(cargar).toHaveBeenCalledTimes(1);
    expect(plugin.initialize).toHaveBeenCalledTimes(1);
    expect(plugin.initialize).toHaveBeenCalledWith({
      google: { webClientId: ID_WEB, skipAuthOnlyAuthorizationAfterSignIn: true },
    });
    expect(plugin.login).toHaveBeenCalledWith({ provider: 'google', options: {} });
  });

  it('en la web o sin ID de cliente no está disponible ni carga el plugin', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 't' } }));
    const { proveedor, cargar } = preparar(plugin, { android: false });

    expect(proveedor.disponible).toBe(false);
    await expect(proveedor.obtenerIdToken()).rejects.toBeInstanceOf(ErrorGoogleNoDisponible);
    expect(cargar).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    expect(preparar(plugin, { idCliente: null }).proveedor.disponible).toBe(false);
  });

  it('si la persona cierra la ventana de Google → ErrorGoogleCancelado', async () => {
    const plugin = crearPlugin(async () => {
      throw new Error('User cancelled the selector');
    });
    const { proveedor } = preparar(plugin);

    await expect(proveedor.obtenerIdToken()).rejects.toBeInstanceOf(ErrorGoogleCancelado);
  });

  it('otros fallos del plugin o una respuesta sin idToken → ErrorGoogleNoDisponible', async () => {
    const falla = crearPlugin(async () => {
      throw new Error('[28444] Developer console is not set up correctly');
    });
    await expect(preparar(falla).proveedor.obtenerIdToken()).rejects.toMatchObject({
      name: 'ErrorGoogleNoDisponible',
      detalle: '[28444] Developer console is not set up correctly',
    });

    TestBed.resetTestingModule();
    const sinToken = crearPlugin(async () => ({ result: { idToken: null } }));
    await expect(preparar(sinToken).proveedor.obtenerIdToken()).rejects.toBeInstanceOf(
      ErrorGoogleNoDisponible,
    );
  });

  it('si la inicialización falla, el siguiente intento vuelve a inicializar', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 'token' } }));
    plugin.initialize.mockRejectedValueOnce(new Error('sin servicios de Google'));
    const { proveedor } = preparar(plugin);

    await expect(proveedor.obtenerIdToken()).rejects.toBeInstanceOf(ErrorGoogleNoDisponible);
    expect(await proveedor.obtenerIdToken()).toBe('token');
    expect(plugin.initialize).toHaveBeenCalledTimes(2);
  });
});
