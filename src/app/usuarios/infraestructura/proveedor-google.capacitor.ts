import { inject, Injectable, InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import { environment } from '../../../environments/environment';
import { ProveedorGoogle } from '../aplicacion/puertos/proveedor-google.puerto';
import { ErrorGoogleCancelado, ErrorGoogleNoDisponible } from '../dominio/errores';
import { NAVEGADOR_GOOGLE, RETORNO_GOOGLE, salirHaciaGoogle, sigueVigente } from './google-misma-pestana';

/** ID de cliente **web** de Google Cloud (público, D-83). */
export const ID_CLIENTE_WEB_GOOGLE = new InjectionToken<string | null>('ID_CLIENTE_WEB_GOOGLE', {
  providedIn: 'root',
  factory: () => environment.googleClientIdWeb ?? null,
});

/** `true` en Android: en el navegador Google exige otra configuración (orígenes web). */
export const ES_ANDROID_GOOGLE = new InjectionToken<boolean>('ES_ANDROID_GOOGLE', {
  providedIn: 'root',
  factory: () => Capacitor.isNativePlatform(),
});

/**
 * DEC-91: en el navegador, Google solo acepta volver a direcciones `https` o en la propia PC
 * (`localhost`). Devuelve el origen si se puede usar Google ahí; `null` si no (p. ej. por la IP de
 * la PC desde el celular: `http://192.168.1.3:4300`).
 */
export function origenWebParaGoogle(origen: string): string | null {
  try {
    const url = new URL(origen);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    return url.protocol === 'https:' || (url.protocol === 'http:' && local) ? url.origin : null;
  } catch {
    return null;
  }
}

/** DEC-91: el origen web donde se puede usar Google; `null` en Android o donde Google no lo permite. */
export const ORIGEN_WEB_GOOGLE = new InjectionToken<string | null>('ORIGEN_WEB_GOOGLE', {
  providedIn: 'root',
  factory: () =>
    Capacitor.isNativePlatform() || typeof location === 'undefined' ? null : origenWebParaGoogle(location.origin),
});

/** Lo que se usa del plugin `@capgo/capacitor-social-login` (se reemplaza en las pruebas). */
export interface PluginInicioSocial {
  initialize(opciones: {
    google: {
      webClientId: string;
      skipAuthOnlyAuthorizationAfterSignIn?: boolean;
    };
  }): Promise<void>;
  login(opciones: { provider: 'google'; options: Record<string, never> }): Promise<{
    result?: { idToken?: string | null };
  }>;
}

export const PLUGIN_INICIO_SOCIAL = new InjectionToken<() => Promise<PluginInicioSocial>>(
  'PLUGIN_INICIO_SOCIAL',
  {
    providedIn: 'root',
    // Se carga solo al tocar el botón: no pesa en el arranque de la app.
    factory: () => () =>
      import('@capgo/capacitor-social-login').then(
        (m) => m.SocialLogin as unknown as PluginInicioSocial,
      ),
  },
);

function textoDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** El usuario cerró la ventana de Google (el plugin lo informa en el mensaje). */
function esCancelacion(error: unknown): boolean {
  return /cancel/i.test(textoDe(error));
}

/**
 * Adaptador con `@capgo/capacitor-social-login` (D-83). En Android usa el Credential
 * Manager del sistema: muestra las cuentas de Google del teléfono. Solo pide el ID token
 * (`skipAuthOnlyAuthorizationAfterSignIn`): no hace falta ningún permiso extra de Google.
 *
 * En la web no usa el plugin: va a Google en la misma pestaña y vuelve (D-207).
 */
@Injectable({ providedIn: 'root' })
export class ProveedorGoogleCapacitor implements ProveedorGoogle {
  private readonly idCliente = inject(ID_CLIENTE_WEB_GOOGLE);
  private readonly cargarPlugin = inject(PLUGIN_INICIO_SOCIAL);
  private readonly android = inject(ES_ANDROID_GOOGLE);
  private readonly origenWeb = inject(ORIGEN_WEB_GOOGLE);
  /** En Android; y, desde DEC-91, en el navegador de la PC (`localhost`) o con `https`. */
  readonly disponible = (this.android || this.origenWeb !== null) && !!this.idCliente;

  private readonly navegador = inject(NAVEGADOR_GOOGLE);
  private retorno = inject(RETORNO_GOOGLE);

  get vuelveDeGoogle(): boolean {
    return this.retorno !== null && sigueVigente(this.retorno);
  }

  private inicializado: Promise<PluginInicioSocial> | null = null;

  async obtenerIdToken(): Promise<string> {
    if (!this.disponible || !this.idCliente) {
      throw new ErrorGoogleNoDisponible('Google no está configurado en este dispositivo.');
    }
    if (!this.android) return this.enLaWeb(this.idCliente);
    const plugin = await this.iniciar(this.idCliente);
    let respuesta: Awaited<ReturnType<PluginInicioSocial['login']>>;
    try {
      respuesta = await plugin.login({ provider: 'google', options: {} });
    } catch (error) {
      if (esCancelacion(error)) throw new ErrorGoogleCancelado();
      throw new ErrorGoogleNoDisponible(textoDe(error));
    }
    const idToken = respuesta.result?.idToken;
    if (typeof idToken !== 'string' || idToken.length === 0) {
      throw new ErrorGoogleNoDisponible('Google respondió sin idToken.');
    }
    return idToken;
  }

  /** D-207: entrega lo que trajo Google o, si no se viene de allí, sale hacia Google. */
  private enLaWeb(idCliente: string): Promise<string> {
    const retorno = this.vuelveDeGoogle ? this.retorno : null;
    this.retorno = null;
    if (retorno?.tipo === 'token') return Promise.resolve(retorno.idToken);
    if (retorno?.tipo === 'cancelado') return Promise.reject(new ErrorGoogleCancelado());
    if (retorno?.tipo === 'error') return Promise.reject(new ErrorGoogleNoDisponible(retorno.detalle));
    // La página se va: la promesa solo termina si la persona regresa con «Atrás».
    return new Promise((_, rechazar) => {
      this.navegador.alVolverAtras(() => rechazar(new ErrorGoogleCancelado()));
      salirHaciaGoogle(this.navegador, idCliente, this.origenWeb ?? '');
    });
  }

  private iniciar(idCliente: string): Promise<PluginInicioSocial> {
    this.inicializado ??= this.cargarPlugin()
      .then(async (plugin) => {
        await plugin.initialize({
          google: { webClientId: idCliente, skipAuthOnlyAuthorizationAfterSignIn: true },
        });
        return plugin;
      })
      .catch((error: unknown) => {
        this.inicializado = null;
        throw new ErrorGoogleNoDisponible(`Al iniciar el plugin: ${textoDe(error)}`);
      });
    return this.inicializado;
  }
}
