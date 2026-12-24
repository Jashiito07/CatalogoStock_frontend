import { InjectionToken } from '@angular/core';

/**
 * D-207: en la web, Google se abre en la misma pestaña y vuelve a la app con el ID token en la
 * dirección (`/#id_token=…`). Antes se abría otra pestaña, y Safari en el iPhone la dejaba en
 * blanco la primera vez.
 */
const CLAVE_PENDIENTE = 'catalogostock_google_pendiente';
const URL_GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth';
/** El resultado solo sirve para la pantalla que se abre al volver, no para una visita posterior. */
const VIGENCIA_RETORNO_MS = 60_000;

/** Lo que se recuerda en la pestaña mientras la persona está en Google. */
interface Pendiente {
  readonly state: string;
  readonly nonce: string;
  /** Pantalla desde la que salió (`/ingreso` o `/registro`). */
  readonly ruta: string;
}

/** Con lo que volvió Google. */
export type RetornoGoogle = { readonly recibidoEn: number } & (
  | { readonly tipo: 'token'; readonly idToken: string }
  | { readonly tipo: 'cancelado' }
  | { readonly tipo: 'error'; readonly detalle: string }
);

/** Resultado de Google recogido en `main.ts` antes de arrancar la app; `null` si no se viene de allí. */
export const RETORNO_GOOGLE = new InjectionToken<RetornoGoogle | null>('RETORNO_GOOGLE', {
  providedIn: 'root',
  factory: () => null,
});

/** Lo que se usa del navegador (se reemplaza en las pruebas). */
export interface NavegadorGoogle {
  readonly almacen: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  rutaActual(): string;
  ir(url: string): void;
  /** Avisa si la persona vuelve con «Atrás» y el navegador muestra la página tal como estaba. */
  alVolverAtras(aviso: () => void): void;
}

export const NAVEGADOR_GOOGLE = new InjectionToken<NavegadorGoogle>('NAVEGADOR_GOOGLE', {
  providedIn: 'root',
  factory: () => ({
    almacen: sessionStorage,
    rutaActual: () => location.pathname,
    ir: (url) => location.assign(url),
    alVolverAtras: (aviso) => {
      const oyente = (evento: PageTransitionEvent) => {
        if (!evento.persisted) return;
        window.removeEventListener('pageshow', oyente);
        aviso();
      };
      window.addEventListener('pageshow', oyente);
    },
  }),
});

/** Sale hacia Google. `state` y `nonce` comprueban al volver que la respuesta es de esta salida. */
export function salirHaciaGoogle(navegador: NavegadorGoogle, idCliente: string, origen: string): void {
  const pendiente: Pendiente = {
    state: crypto.randomUUID(),
    nonce: crypto.randomUUID(),
    ruta: navegador.rutaActual(),
  };
  navegador.almacen.setItem(CLAVE_PENDIENTE, JSON.stringify(pendiente));
  const parametros = new URLSearchParams({
    client_id: idCliente,
    redirect_uri: `${origen}/`,
    response_type: 'id_token',
    scope: 'openid email profile',
    state: pendiente.state,
    nonce: pendiente.nonce,
  });
  navegador.ir(`${URL_GOOGLE}?${parametros.toString()}`);
}

function leerPendiente(texto: string | null): Pendiente | null {
  try {
    const valor = JSON.parse(texto ?? 'null') as Partial<Pendiente> | null;
    return typeof valor?.state === 'string' && typeof valor.nonce === 'string' && typeof valor.ruta === 'string'
      ? { state: valor.state, nonce: valor.nonce, ruta: valor.ruta }
      : null;
  } catch {
    return null;
  }
}

/** El `nonce` del ID token. La firma la comprueba el servidor (D-83). */
function nonceDe(idToken: string): unknown {
  try {
    const cuerpo = (idToken.split('.')[1] ?? '').replaceAll('-', '+').replaceAll('_', '/');
    return (JSON.parse(atob(cuerpo)) as { nonce?: unknown }).nonce;
  } catch {
    return undefined;
  }
}

/**
 * Recoge la respuesta de Google y la quita de la dirección, antes de que arranque la app. Una
 * respuesta que no salió de esta pestaña se descarta: nadie puede iniciar tu sesión con un enlace.
 */
export function recogerRetornoGoogle(
  ventana: Pick<Window, 'location' | 'history' | 'sessionStorage'>,
  ahora = Date.now(),
): RetornoGoogle | null {
  const hash = new URLSearchParams(ventana.location.hash.replace(/^#/, ''));
  const idToken = hash.get('id_token');
  const error = hash.get('error');
  if (idToken === null && error === null) return null;

  const pendiente = leerPendiente(ventana.sessionStorage.getItem(CLAVE_PENDIENTE));
  ventana.sessionStorage.removeItem(CLAVE_PENDIENTE);
  const esMia = pendiente !== null && hash.get('state') === pendiente.state;
  ventana.history.replaceState(null, '', esMia && /^\/[a-z-]+$/.test(pendiente.ruta) ? pendiente.ruta : '/');
  if (!esMia) return null;

  if (error === 'access_denied') return { tipo: 'cancelado', recibidoEn: ahora };
  if (idToken === null) return { tipo: 'error', detalle: `Google respondió: ${error}`, recibidoEn: ahora };
  return nonceDe(idToken) === pendiente.nonce
    ? { tipo: 'token', idToken, recibidoEn: ahora }
    : { tipo: 'error', detalle: 'La respuesta de Google no corresponde a este intento.', recibidoEn: ahora };
}

export function sigueVigente(retorno: RetornoGoogle, ahora = Date.now()): boolean {
  return ahora - retorno.recibidoEn < VIGENCIA_RETORNO_MS;
}
