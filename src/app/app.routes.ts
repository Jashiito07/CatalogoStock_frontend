import { Routes } from '@angular/router';

import {
  conSesionGuard,
  correoVerificadoGuard,
  sinSesionGuard,
  sinVerificarGuard,
} from './usuarios/presentacion/guards-sesion';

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
    // D-83: completar la cuenta nueva creada con Google (celular, fecha, declaración, aviso).
    path: 'completar-registro',
    title: 'Completa tu cuenta · CatálogoStock',
    canActivate: [sinSesionGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/completar-google.page').then((m) => m.CompletarGooglePage),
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
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () =>
      import('./inicio/presentacion/inicio-cliente.page').then((m) => m.InicioClientePage),
  },
  {
    // RF-CAT-03 / RF-CAT-05: lista de productos en línea (subfase 2.7; sin conexión en F4).
    path: 'catalogo',
    title: 'Catálogo · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () =>
      import('./productos/presentacion/catalogo.page').then((m) => m.CatalogoPage),
  },
  {
    // F5: carrito (RF-CAR-01 a RF-CAR-05; D-86 a D-89). Funciona sin conexión.
    path: 'carrito',
    title: 'Carrito · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () => import('./carrito/presentacion/carrito.page').then((m) => m.CarritoPage),
  },
  {
    // F5: guardados para después (RF-CAR-05, RF-CAR-06, CA-15).
    // F6: pedidos del Cliente (RF-PED-02, RF-PED-04, RF-PED-05). Funcionan sin conexión.
    path: 'pedidos',
    title: 'Mis pedidos · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () => import('./pedidos/presentacion/mis-pedidos.page').then((m) => m.MisPedidosPage),
  },
  {
    path: 'pedidos/:clave',
    title: 'Pedido · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () => import('./pedidos/presentacion/detalle-pedido.page').then((m) => m.DetallePedidoPage),
  },
  {
    path: 'guardados',
    title: 'Guardados · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () =>
      import('./carrito/presentacion/guardados.page').then((m) => m.GuardadosPage),
  },
  {
    // P-033 / D-65: catálogos de campaña en PDF (descargar, abrir sin conexión, quitar).
    path: 'catalogos',
    title: 'Catálogos · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () =>
      import('./catalogos/presentacion/catalogos.page').then((m) => m.CatalogosPage),
  },
  {
    // D-119: revista interactiva (las páginas del catálogo como imágenes).
    path: 'catalogos/:id/revista',
    title: 'Revista · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () =>
      import('./catalogos/presentacion/revista/revista.page').then((m) => m.RevistaPage),
  },
  {
    // F10 (D-179): chatbot; con `?producto=<id>` es el asistente de ese producto (RF-ASI-01).
    path: 'preguntar',
    title: 'Pregúntame · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadChildren: () => import('./chatbot/chatbot.routes').then((m) => m.rutasChatbot),
  },
  {
    // RF-CAT-06 (D-206): los pasos para comprar. Funciona sin conexión.
    path: 'como-comprar',
    title: 'Cómo comprar · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () => import('./inicio/presentacion/como-comprar.page').then((m) => m.ComoComprarPage),
  },
  {
    // FID (D-97, D-101): «Mi fidelidad», el álbum de fichas y el premio.
    path: 'fidelidad',
    title: 'Mi fidelidad · CatálogoStock',
    canActivate: [conSesionGuard, correoVerificadoGuard],
    loadComponent: () => import('./fidelidad/presentacion/fidelidad.page').then((m) => m.FidelidadPage),
  },
  {
    // D-84: sin el correo verificado no se usa el catálogo; aquí se confirma el código.
    path: 'verifica-tu-correo',
    title: 'Verifica tu correo · CatálogoStock',
    canActivate: [conSesionGuard, sinVerificarGuard],
    loadComponent: () =>
      import('./usuarios/presentacion/verifica-correo.page').then((m) => m.VerificaCorreoPage),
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
