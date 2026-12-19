import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiPedidos } from '../aplicacion/puertos/pedidos.puertos';
import { esPedidoServidor, PedidoServidor, SolicitudPedido } from '../dominio/pedido';

/** Rutas del contrato de pedidos (relativas a `/api/v1`). */
export const RUTAS_PEDIDOS = {
  pedidos: '/pedidos',
} as const;

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function respuestaInvalida(): ErrorApi {
  return new ErrorApi(500, 'ERROR_INTERNO', 'Respuesta inesperada del servidor.');
}

/** Adaptador HTTP de pedidos (docs/contrato-api/pedidos.md). El token lo agrega el interceptor. */
@Injectable({ providedIn: 'root' })
export class ApiPedidosHttp implements ApiPedidos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async crear(solicitud: SolicitudPedido): Promise<PedidoServidor> {
    return this.pedido(this.http.post<unknown>(`${this.urlApi}${RUTAS_PEDIDOS.pedidos}`, solicitud));
  }

  async listar(): Promise<PedidoServidor[]> {
    const cuerpo = await this.solicitar(
      this.http.get<unknown>(`${this.urlApi}${RUTAS_PEDIDOS.pedidos}`, { params: { tamanio: '50' } }),
    );
    const elementos = (cuerpo as Record<string, unknown> | null)?.['elementos'];
    if (!Array.isArray(elementos) || !elementos.every(esPedidoServidor)) throw respuestaInvalida();
    return elementos;
  }

  async modificar(
    id: string,
    idCambio: string,
    lineas: readonly { id: string; cantidad: number }[],
  ): Promise<PedidoServidor> {
    if (!FORMATO_UUID.test(id)) throw respuestaInvalida();
    return this.pedido(
      this.http.patch<unknown>(`${this.urlApi}${RUTAS_PEDIDOS.pedidos}/${id}`, { idCambio, lineas }),
    );
  }

  async cancelar(id: string, idCambio: string, motivo: string | null): Promise<PedidoServidor> {
    if (!FORMATO_UUID.test(id)) throw respuestaInvalida();
    return this.pedido(
      this.http.post<unknown>(`${this.urlApi}${RUTAS_PEDIDOS.pedidos}/${id}/cancelar`, {
        idCambio,
        ...(motivo === null ? {} : { motivo }),
      }),
    );
  }

  private async pedido(solicitud: Observable<unknown>): Promise<PedidoServidor> {
    const cuerpo = await this.solicitar(solicitud);
    if (!esPedidoServidor(cuerpo)) throw respuestaInvalida();
    return cuerpo;
  }

  private async solicitar(solicitud: Observable<unknown>): Promise<unknown> {
    try {
      return await firstValueFrom(solicitud, { defaultValue: null });
    } catch (error) {
      throw convertirErrorHttp(error);
    }
  }
}
