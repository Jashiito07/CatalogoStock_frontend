import { inject, Provider } from '@angular/core';

import { BASE_DATOS_LOCAL, CONECTIVIDAD } from '../compartido/compartido.providers';
import { GestionFidelidad } from './aplicacion/gestion-fidelidad';
import { AlmacenFidelidadSqlite, ApiFidelidadHttp } from './infraestructura/fidelidad.adaptadores';

/** Programa de fidelidad del Cliente (FID; contrato fidelidad.md). */
export function proveerFidelidad(): Provider[] {
  return [
    {
      provide: GestionFidelidad,
      useFactory: () =>
        new GestionFidelidad(
          inject(ApiFidelidadHttp),
          new AlmacenFidelidadSqlite(inject(BASE_DATOS_LOCAL)),
          inject(CONECTIVIDAD),
        ),
    },
  ];
}
