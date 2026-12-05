import { inject, InjectionToken, Provider } from '@angular/core';

import { BASE_DATOS_LOCAL, CONECTIVIDAD } from '../compartido/compartido.providers';
import { BuscarPorCodigo } from './aplicacion/casos-uso/buscar-por-codigo.caso-uso';
import { ConsultarMarcas } from './aplicacion/casos-uso/consultar-marcas.caso-uso';
import { ConsultarProductos } from './aplicacion/casos-uso/consultar-productos.caso-uso';
import { SincronizarCatalogo } from './aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { ApiProductos } from './aplicacion/puertos/api-productos.puerto';
import { CatalogoLocal, FotosLocales } from './aplicacion/puertos/catalogo-local.puerto';
import { ApiProductosHttp } from './infraestructura/api-productos.http';
import { CatalogoLocalSqlite } from './infraestructura/catalogo-local.sqlite';
import { FotosLocalesCapacitor } from './infraestructura/fotos-locales.capacitor';

export const API_PRODUCTOS = new InjectionToken<ApiProductos>('API_PRODUCTOS');
export const CATALOGO_LOCAL = new InjectionToken<CatalogoLocal>('CATALOGO_LOCAL');
export const FOTOS_LOCALES = new InjectionToken<FotosLocales>('FOTOS_LOCALES');

/** Puertos y casos de uso del módulo productos (2.7 en línea; F4 sin conexión, D-79 a D-81). */
export function proveerProductos(): Provider[] {
  return [
    { provide: API_PRODUCTOS, useExisting: ApiProductosHttp },
    { provide: CATALOGO_LOCAL, useFactory: () => new CatalogoLocalSqlite(inject(BASE_DATOS_LOCAL)) },
    { provide: FOTOS_LOCALES, useExisting: FotosLocalesCapacitor },
    {
      // Una sola instancia: evita dos descargas a la vez.
      provide: SincronizarCatalogo,
      useFactory: () =>
        new SincronizarCatalogo(
          inject(API_PRODUCTOS),
          inject(CATALOGO_LOCAL),
          inject(FOTOS_LOCALES),
          inject(CONECTIVIDAD),
        ),
    },
    {
      provide: ConsultarProductos,
      useFactory: () =>
        new ConsultarProductos(
          inject(CATALOGO_LOCAL),
          inject(FOTOS_LOCALES),
          inject(SincronizarCatalogo),
          inject(CONECTIVIDAD),
        ),
    },
    {
      // D-90: agregar por código, sin conexión con el catálogo descargado.
      provide: BuscarPorCodigo,
      useFactory: () =>
        new BuscarPorCodigo(inject(CATALOGO_LOCAL), inject(FOTOS_LOCALES), inject(CONECTIVIDAD)),
    },
    {
      provide: ConsultarMarcas,
      useFactory: () =>
        new ConsultarMarcas(inject(CATALOGO_LOCAL), inject(SincronizarCatalogo), inject(CONECTIVIDAD)),
    },
  ];
}
