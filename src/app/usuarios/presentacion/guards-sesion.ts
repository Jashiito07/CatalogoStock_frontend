import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { GestorSesion } from '../aplicacion/gestor-sesion';

/**
 * PA-12: sin sesión no se ve ninguna pantalla interna. Con una sesión guardada entra
 * aunque no haya conexión o el token de acceso haya vencido (D-10). El rol solo decide
 * qué pantalla mostrar; la API comprueba siempre los permisos (RF-USU-03).
 */
export const conSesionGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sesion = await inject(GestorSesion).restaurar();
  return sesion !== null && sesion.usuario.rol === 'CLIENTE'
    ? true
    : router.createUrlTree(['/bienvenida']);
};

/** Bienvenida, registro e ingreso solo se muestran sin sesión. */
export const sinSesionGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sesion = await inject(GestorSesion).restaurar();
  return sesion === null || sesion.usuario.rol !== 'CLIENTE'
    ? true
    : router.createUrlTree(['/inicio']);
};

/** D-84: `true` si el correo del Cliente ya está verificado. */
export function tieneCorreoVerificado(usuario: { readonly correoVerificadoEn?: string | null }): boolean {
  return typeof usuario.correoVerificadoEn === 'string' && usuario.correoVerificadoEn !== '';
}

/**
 * D-84: el catálogo y las demás pantallas de compra exigen el correo verificado. Sin él, el
 * Cliente va a «Verifica tu correo». La API también lo exige (403 `CORREO_NO_VERIFICADO`).
 */
export const correoVerificadoGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sesion = await inject(GestorSesion).restaurar();
  if (sesion === null) return router.createUrlTree(['/bienvenida']);
  return tieneCorreoVerificado(sesion.usuario) ? true : router.createUrlTree(['/verifica-tu-correo']);
};

/** «Verifica tu correo» solo se muestra mientras falte verificarlo. */
export const sinVerificarGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sesion = await inject(GestorSesion).restaurar();
  if (sesion === null) return router.createUrlTree(['/bienvenida']);
  return tieneCorreoVerificado(sesion.usuario) ? router.createUrlTree(['/inicio']) : true;
};
