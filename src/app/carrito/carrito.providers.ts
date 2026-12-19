import { inject, InjectionToken, Provider } from '@angular/core';

import {
  BASE_DATOS_LOCAL,
  CONECTIVIDAD,
  CONTADOR_CARRITO,
  LIMPIEZAS_DE_CUENTA,
} from '../compartido/compartido.providers';
import { IndiceEncargo } from '../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { CATALOGO_LOCAL, FOTOS_LOCALES } from '../productos/productos.providers';
import { GestionCarrito } from './aplicacion/gestion-carrito';
import { GestionEncargos } from './aplicacion/gestion-encargos';
import { RepositorioCarrito } from './aplicacion/puertos/carrito.puertos';
import { CatalogoParaCarritoLocal } from './infraestructura/catalogo-para-carrito';
import { ConsultaDisponibilidadHttp } from './infraestructura/consulta-disponibilidad.http';
import { RepositorioCarritoSqlite } from './infraestructura/repositorio-carrito.sqlite';
import { CarritoEnPantalla } from './presentacion/carrito-en-pantalla';

export const REPOSITORIO_CARRITO = new InjectionToken<RepositorioCarrito>('REPOSITORIO_CARRITO');

/** Puertos y casos de uso del carrito y de guardados (F5, D-86 a D-89). */
export function proveerCarrito(): Provider[] {
  return [
    {
      provide: REPOSITORIO_CARRITO,
      useFactory: () => new RepositorioCarritoSqlite(inject(BASE_DATOS_LOCAL)),
    },
    {
      provide: GestionCarrito,
      useFactory: () =>
        new GestionCarrito(
          inject(REPOSITORIO_CARRITO),
          new CatalogoParaCarritoLocal(inject(CATALOGO_LOCAL), inject(FOTOS_LOCALES)),
          inject(ConsultaDisponibilidadHttp),
          inject(CONECTIVIDAD),
        ),
    },
    {
      // F5b: encargos por código (sección «Por encargo», D-95).
      provide: GestionEncargos,
      useFactory: () => new GestionEncargos(inject(REPOSITORIO_CARRITO), inject(IndiceEncargo)),
    },
    { provide: CONTADOR_CARRITO, useFactory: () => inject(CarritoEnPantalla).contador },
    {
      provide: LIMPIEZAS_DE_CUENTA,
      multi: true,
      useFactory: () => {
        const repositorio = inject(REPOSITORIO_CARRITO);
        return (usuarioId: string) => repositorio.borrarDeCuenta(usuarioId);
      },
    },
  ];
}
