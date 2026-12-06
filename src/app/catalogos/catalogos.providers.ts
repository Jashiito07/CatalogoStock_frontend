import { inject, InjectionToken, Provider } from '@angular/core';

import { BASE_DATOS_LOCAL, CONECTIVIDAD } from '../compartido/compartido.providers';
import { GestionCatalogos } from './aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { IndiceEncargo } from './aplicacion/casos-uso/indice-encargo.caso-uso';
import { ApiCatalogos } from './aplicacion/puertos/api-catalogos.puerto';
import { ArchivosCatalogo } from './aplicacion/puertos/archivos-catalogo.puerto';
import { RepositorioCatalogosDescargados } from './aplicacion/puertos/repositorio-catalogos.puerto';
import { ApiCatalogosHttp } from './infraestructura/api-catalogos.http';
import { ArchivosCatalogoCapacitor } from './infraestructura/archivos-catalogo.capacitor';
import { IndiceEncargoSqlite } from './infraestructura/indice-encargo.sqlite';
import { RepositorioCatalogosSqlite } from './infraestructura/repositorio-catalogos.sqlite';

export const API_CATALOGOS = new InjectionToken<ApiCatalogos>('API_CATALOGOS');
export const REPOSITORIO_CATALOGOS = new InjectionToken<RepositorioCatalogosDescargados>(
  'REPOSITORIO_CATALOGOS',
);
export const ARCHIVOS_CATALOGO = new InjectionToken<ArchivosCatalogo>('ARCHIVOS_CATALOGO');

/** Puertos y casos de uso del módulo catálogos PDF (P-033, D-65). */
export function proveerCatalogos(): Provider[] {
  return [
    { provide: API_CATALOGOS, useExisting: ApiCatalogosHttp },
    { provide: ARCHIVOS_CATALOGO, useExisting: ArchivosCatalogoCapacitor },
    {
      provide: REPOSITORIO_CATALOGOS,
      useFactory: () => new RepositorioCatalogosSqlite(inject(BASE_DATOS_LOCAL)),
    },
    {
      provide: GestionCatalogos,
      useFactory: () =>
        new GestionCatalogos(
          inject(API_CATALOGOS),
          inject(REPOSITORIO_CATALOGOS),
          inject(ARCHIVOS_CATALOGO),
          inject(CONECTIVIDAD),
        ),
    },
    {
      // F5b / D-91: índice de códigos por encargo, descargado para buscar sin conexión.
      provide: IndiceEncargo,
      useFactory: () =>
        new IndiceEncargo(
          inject(API_CATALOGOS),
          new IndiceEncargoSqlite(inject(BASE_DATOS_LOCAL)),
          inject(CONECTIVIDAD),
        ),
    },
  ];
}
