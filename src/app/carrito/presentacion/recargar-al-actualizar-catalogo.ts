import { effect, inject } from '@angular/core';

import { EstadoCatalogoLocal } from '../../productos/presentacion/estado-catalogo-local';
import { CarritoEnPantalla } from './carrito-en-pantalla';

/**
 * Tras cada descarga del catálogo (D-81) vuelve a leer el carrito: así un producto que dejó de estar
 * disponible pasa a «No disponible por ahora» (D-88) sin salir de la pantalla. Se usa en las páginas
 * Carrito y Guardados (cargadas aparte) para no sumar el estado del catálogo al arranque.
 * Llamar en un contexto de inyección.
 */
export function recargarAlActualizarCatalogo(): void {
  const local = inject(EstadoCatalogoLocal);
  const carrito = inject(CarritoEnPantalla);
  let versionVista = local.version();
  effect(() => {
    const version = local.version();
    if (version === versionVista) return;
    versionVista = version;
    void carrito.recargar();
  });
}
