import { inject, Provider } from '@angular/core';

import { CONECTIVIDAD } from '../compartido/compartido.providers';
import { generarUuid } from '../compartido/infraestructura/generar-uuid';
import { GestionPagos } from './aplicacion/gestion-pagos';
import { ApiPagosHttp } from './infraestructura/api-pagos.http';

/** Pagos por transferencia del Cliente (F7; contrato pagos.md). */
export function proveerPagos(): Provider[] {
  return [
    {
      provide: GestionPagos,
      useFactory: () => new GestionPagos(inject(ApiPagosHttp), inject(CONECTIVIDAD), generarUuid),
    },
  ];
}
