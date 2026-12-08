import { EnvironmentProviders, inject, InjectionToken, Provider, provideEnvironmentInitializer } from '@angular/core';

import { GestionCarrito } from '../carrito/aplicacion/gestion-carrito';
import { GestionEncargos } from '../carrito/aplicacion/gestion-encargos';
import { BASE_DATOS_LOCAL, CONECTIVIDAD, LIMPIEZAS_DE_CUENTA } from '../compartido/compartido.providers';
import { generarUuid } from '../compartido/infraestructura/generar-uuid';
import { GestionPedidos } from './aplicacion/gestion-pedidos';
import { RepositorioPedidosLocales } from './aplicacion/puertos/pedidos.puertos';
import { ApiPedidosHttp } from './infraestructura/api-pedidos.http';
import { CarritoParaPedidosLocal } from './infraestructura/carrito-para-pedidos';
import { RepositorioPedidosSqlite } from './infraestructura/repositorio-pedidos.sqlite';
import { PedidosEnPantalla } from './presentacion/pedidos-en-pantalla';

export const REPOSITORIO_PEDIDOS = new InjectionToken<RepositorioPedidosLocales>('REPOSITORIO_PEDIDOS');

/** Pedidos y cola de envío (F6; contrato pedidos.md). */
export function proveerPedidos(): (Provider | EnvironmentProviders)[] {
  return [
    // CA-17: la cola se envía sola desde que abre la app (y al volver la conexión).
    provideEnvironmentInitializer(() => void inject(PedidosEnPantalla)),
    {
      provide: REPOSITORIO_PEDIDOS,
      useFactory: () => new RepositorioPedidosSqlite(inject(BASE_DATOS_LOCAL)),
    },
    {
      provide: GestionPedidos,
      useFactory: () =>
        new GestionPedidos(
          inject(REPOSITORIO_PEDIDOS),
          inject(ApiPedidosHttp),
          new CarritoParaPedidosLocal(inject(GestionCarrito), inject(GestionEncargos)),
          inject(CONECTIVIDAD),
          generarUuid,
        ),
    },
    {
      provide: LIMPIEZAS_DE_CUENTA,
      multi: true,
      useFactory: () => {
        const repositorio = inject(REPOSITORIO_PEDIDOS);
        return (usuarioId: string) => repositorio.borrarDeCuenta(usuarioId);
      },
    },
  ];
}
