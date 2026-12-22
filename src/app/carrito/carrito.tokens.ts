import { InjectionToken } from '@angular/core';

import { RepositorioCarrito } from './aplicacion/puertos/carrito.puertos';

/** Aparte de `carrito.providers.ts` para que las pantallas lo usen sin una importación circular. */
export const REPOSITORIO_CARRITO = new InjectionToken<RepositorioCarrito>('REPOSITORIO_CARRITO');
