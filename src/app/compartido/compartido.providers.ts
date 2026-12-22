import { DOCUMENT, inject, InjectionToken, Provider, Signal, signal } from '@angular/core';

import { environment } from '../../environments/environment';
import { UrlsPoliticas, urlsPoliticasDe } from './dominio/politicas';
import { BaseDatosLocal } from './aplicacion/puertos/base-datos-local.puerto';
import { Conectividad } from './aplicacion/puertos/conectividad.puerto';
import { ReductorImagen } from './aplicacion/puertos/reductor-imagen.puerto';
import { BaseDatosSqlite } from './infraestructura/base-datos';
import { BarraEstadoCapacitor } from './infraestructura/barra-estado-capacitor';
import { ConectividadCapacitor } from './infraestructura/conectividad-capacitor';
import { PreferenciaTemaSqlite } from './infraestructura/preferencia-tema.sqlite';
import { ReductorImagenCanvas } from './infraestructura/reductor-imagen.canvas';
import { resolverUrlApi, resolverUrlPanel } from './infraestructura/url-api';
import { ALMACEN_PREFERENCIA_TEMA, BARRA_ESTADO } from './presentacion/tema/servicio-tema';

/** Puerto de la base de datos local; los casos de uso lo reciben por inyección. */
export const BASE_DATOS_LOCAL = new InjectionToken<BaseDatosLocal>('BASE_DATOS_LOCAL');

/** Puerto del estado de la conexión del dispositivo. */
export const CONECTIVIDAD = new InjectionToken<Conectividad>('CONECTIVIDAD');

/**
 * F5 / RNF-12: unidades en el carrito para la insignia de la barra de pestañas. Lo provee el
 * módulo carrito; sin él vale 0 (así `compartido` no depende de `carrito`).
 */
export const CONTADOR_CARRITO = new InjectionToken<Signal<number>>('CONTADOR_CARRITO', {
  providedIn: 'root',
  factory: () => signal(0).asReadonly(),
});

/**
 * D-89: tareas que borran los datos locales de una cuenta cuando el Cliente la elimina (por
 * ejemplo, su carrito). Cada módulo agrega la suya con `multi: true`.
 */
export type LimpiezaDeCuenta = (usuarioId: string) => Promise<void>;
export const LIMPIEZAS_DE_CUENTA = new InjectionToken<readonly LimpiezaDeCuenta[]>(
  'LIMPIEZAS_DE_CUENTA',
);

/** D-146: reduce las fotos pesadas en el celular antes de subirlas (comprobantes). */
export const REDUCTOR_IMAGEN = new InjectionToken<ReductorImagen>('REDUCTOR_IMAGEN', {
  providedIn: 'root',
  factory: () => new ReductorImagenCanvas(),
});

/** F9: abre un enlace fuera de la app (en el celular, `wa.me` abre WhatsApp). Se reemplaza en las pruebas. */
export const ABRIR_ENLACE = new InjectionToken<(url: string) => void>('ABRIR_ENLACE', {
  providedIn: 'root',
  factory: () => (url: string) => void window.open(url, '_blank', 'noopener'),
});

/** URL base de la API (`…/api/v1`, sin barra final). */
export const URL_API = new InjectionToken<string>('URL_API', {
  providedIn: 'root',
  factory: () => resolverUrlApi(environment, inject(DOCUMENT).defaultView?.location ?? null),
});

/** RF-USU-07: direcciones públicas de la política de privacidad, los términos y eliminar cuenta. */
export const URLS_POLITICAS = new InjectionToken<UrlsPoliticas>('URLS_POLITICAS', {
  providedIn: 'root',
  factory: () => urlsPoliticasDe(inject(URL_API)),
});

/** URL del panel web del Vendedor (D-37), sin barra final. */
export const URL_PANEL = new InjectionToken<string>('URL_PANEL', {
  providedIn: 'root',
  factory: () => resolverUrlPanel(environment, inject(DOCUMENT).defaultView?.location ?? null),
});

/** Asocia los puertos compartidos con sus adaptadores. */
export function proveerCompartido(): Provider[] {
  return [
    { provide: BASE_DATOS_LOCAL, useExisting: BaseDatosSqlite },
    { provide: CONECTIVIDAD, useExisting: ConectividadCapacitor },
    { provide: BARRA_ESTADO, useFactory: () => new BarraEstadoCapacitor() },
    {
      provide: ALMACEN_PREFERENCIA_TEMA,
      useFactory: () => new PreferenciaTemaSqlite(inject(BASE_DATOS_LOCAL)),
    },
  ];
}
