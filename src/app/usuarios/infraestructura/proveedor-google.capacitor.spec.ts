import { TestBed } from '@angular/core/testing';

import { ErrorGoogleCancelado, ErrorGoogleNoDisponible } from '../dominio/errores';
import { NAVEGADOR_GOOGLE, NavegadorGoogle, RETORNO_GOOGLE, RetornoGoogle } from './google-misma-pestana';
import {
  ES_ANDROID_GOOGLE,
  ID_CLIENTE_WEB_GOOGLE,
  ORIGEN_WEB_GOOGLE,
  origenWebParaGoogle,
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
  { android = true, idCliente = ID_WEB as string | null, origenWeb = null as string | null, retorno = null as RetornoGoogle | null } = {},
) {
  const cargar = vi.fn(async () => plugin as PluginInicioSocial);
  const navegador = {
    almacen: { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() },
    rutaActual: () => '/ingreso',
    ir: vi.fn<NavegadorGoogle['ir']>(),
    alVolverAtras: vi.fn<NavegadorGoogle['alVolverAtras']>(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ES_ANDROID_GOOGLE, useValue: android },
      { provide: ID_CLIENTE_WEB_GOOGLE, useValue: idCliente },
      { provide: ORIGEN_WEB_GOOGLE, useValue: origenWeb },
      { provide: PLUGIN_INICIO_SOCIAL, useValue: cargar },
      { provide: NAVEGADOR_GOOGLE, useValue: navegador },
      { provide: RETORNO_GOOGLE, useValue: retorno },
    ],
  });
  return { proveedor: TestBed.inject(ProveedorGoogleCapacitor), cargar, navegador };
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

  it('D-207: en la web va a Google en la misma pestaña, sin cargar el plugin', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 'x' } }));
    const { proveedor, cargar, navegador } = preparar(plugin, { android: false, origenWeb: 'http://localhost:4300' });

    expect(proveedor.vuelveDeGoogle).toBe(false);
    const espera = proveedor.obtenerIdToken();
    // Sale en el mismo toque: no hay ninguna descarga antes (la causa del doble toque en el iPhone).
    expect(navegador.ir).toHaveBeenCalledTimes(1);
    expect(navegador.ir.mock.calls[0][0]).toContain(encodeURIComponent('http://localhost:4300/'));
    expect(cargar).not.toHaveBeenCalled();

    // Si regresa con «Atrás», el botón queda libre y sin mensaje de error.
    navegador.alVolverAtras.mock.calls[0][0]();
    await expect(espera).rejects.toBeInstanceOf(ErrorGoogleCancelado);
  });

  it('D-207: al volver de Google entrega el token una sola vez', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 'x' } }));
    const { proveedor, navegador } = preparar(plugin, {
      android: false,
      origenWeb: 'https://catalogostock.app',
      retorno: { tipo: 'token', idToken: 'token-web', recibidoEn: Date.now() },
    });

    expect(proveedor.vuelveDeGoogle).toBe(true);
    expect(await proveedor.obtenerIdToken()).toBe('token-web');
    expect(proveedor.vuelveDeGoogle).toBe(false);
    expect(navegador.ir).not.toHaveBeenCalled();
  });

  it('D-207: volver cancelado o con error de Google', async () => {
    const plugin = crearPlugin(async () => ({ result: { idToken: 'x' } }));
    const web = { android: false, origenWeb: 'https://catalogostock.app' };
    const cancelado = preparar(plugin, { ...web, retorno: { tipo: 'cancelado', recibidoEn: Date.now() } });
    await expect(cancelado.proveedor.obtenerIdToken()).rejects.toBeInstanceOf(ErrorGoogleCancelado);

    TestBed.resetTestingModule();
    const error = preparar(plugin, { ...web, retorno: { tipo: 'error', detalle: 'motivo', recibidoEn: Date.now() } });
    await expect(error.proveedor.obtenerIdToken()).rejects.toMatchObject({ detalle: 'motivo' });
  });

  it('DEC-91: Google en la web solo con https o localhost (no por la IP de la PC)', () => {
    expect(origenWebParaGoogle('http://localhost:4300')).toBe('http://localhost:4300');
    expect(origenWebParaGoogle('http://127.0.0.1:4200')).toBe('http://127.0.0.1:4200');
    expect(origenWebParaGoogle('https://catalogostock.app')).toBe('https://catalogostock.app');
    expect(origenWebParaGoogle('http://192.168.1.3:4300')).toBeNull();
    expect(origenWebParaGoogle('no es una url')).toBeNull();
  });

  it('en la web sin https ni localhost, o sin ID de cliente, no está disponible ni carga el plugin', async () => {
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
