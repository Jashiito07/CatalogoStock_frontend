import { Injectable, signal } from '@angular/core';

import { RegistroGooglePendiente } from '../aplicacion/casos-uso/ingresar-con-google.caso-uso';

/**
 * D-83: guarda en memoria (nunca en el dispositivo) la cuenta de Google que falta
 * completar, mientras la persona llena el formulario. El comprobante de Google vence en
 * una hora; si se cierra la app, se vuelve a tocar «Continuar con Google».
 */
@Injectable({ providedIn: 'root' })
export class RegistroGoogleEnCurso {
  readonly pendiente = signal<RegistroGooglePendiente | null>(null);
  /** D-183: correo de la cuenta de Google que tiene clave propia, para escribirlo en el ingreso. */
  readonly correoConClave = signal<string | null>(null);
}
