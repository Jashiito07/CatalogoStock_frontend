import { Routes } from '@angular/router';

import { conSesionGuard, sinSesionGuard } from './usuarios/presentacion/guards-sesion';

/**
 * Rutas de la app del Cliente. PA-12: sin sesión solo se ven Bienvenida, Registro,
 * Ingreso y Recuperar clave (RF-USU-05); el resto exige sesión (también guardada y sin
 * conexión, D-10).
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'bienvenida',
    title: 'CatálogoStock',
    canActivate: [sinSesionGuard],
    loadComponent: () =>
      import('./inicio/presentacion/bienvenida.page').then((m) => m.BienvenidaPage),
  },
  {
    path: 'registro',
    title: 'Crear cuenta · CatálogoStock',
    canActivate: [sinSesionGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/registro.page').then((m) => m.RegistroPage),
  },
  {
    path: 'ingreso',
    title: 'Iniciar sesión · CatálogoStock',
    canActivate: [sinSesionGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/ingreso.page').then((m) => m.IngresoPage),
  },
  {
    // RF-USU-05: pública (sin sesión), con el código que genera el Vendedor.
    path: 'recuperar-clave',
    title: 'Recuperar clave · CatálogoStock',
    canActivate: [sinSesionGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/recuperar-clave.page').then((m) => m.RecuperarClavePage),
  },
  {
    // RF-USU-05: cambio de clave con la sesión iniciada.
    path: 'cambiar-clave',
    title: 'Cambiar mi clave · CatálogoStock',
    canActivate: [conSesionGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/cambiar-clave.page').then((m) => m.CambiarClavePage),
  },
  {
    path: 'inicio',
    title: 'Inicio · CatálogoStock',
    canActivate: [conSesionGuard],
    loadComponent: () =>
      import('./inicio/presentacion/inicio-cliente.page').then((m) => m.InicioClientePage),
  },
  {
    // RF-CAT-03 / RF-CAT-05: lista de productos en línea (subfase 2.7; sin conexión en F4).
    path: 'catalogo',
    title: 'Catálogo · CatálogoStock',
    canActivate: [conSesionGuard],
    loadComponent: () =>
      import('./productos/presentacion/catalogo.page').then((m) => m.CatalogoPage),
  },
  {
    // P-033 / D-65: catálogos de campaña en PDF (descargar, abrir sin conexión, quitar).
    path: 'catalogos',
    title: 'Catálogos · CatálogoStock',
    canActivate: [conSesionGuard],
    loadComponent: () =>
      import('./catalogos/presentacion/catalogos.page').then((m) => m.CatalogosPage),
  },
  {
    // RF-USU-05, N2: perfil, verificación de correo, tema y cierre de sesión.
    path: 'cuenta',
    title: 'Cuenta · CatálogoStock',
    canActivate: [conSesionGuard],
    loadComponent: () => import('./usuarios/presentacion/cuenta.page').then((m) => m.CuentaPage),
  },
  { path: '**', redirectTo: 'inicio' },
];
