import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

/**
 * DEC-91: la ventana de Google vuelve a la app con el token en la dirección (`#id_token=…`). En esa
 * ventana no se arranca la app: el plugin entrega el resultado a la pestaña que la abrió y se cierra.
 */
function esVentanaDeGoogle(): boolean {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const vuelve = hash.has('id_token') || hash.has('error');
  return vuelve && (!!window.opener || window.name === 'Google Sign In');
}

if (esVentanaDeGoogle()) {
  void import('@capgo/capacitor-social-login');
} else {
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
}
