import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiTienda } from '../aplicacion/puertos/api-tienda.puerto';

/**
 * Adaptador HTTP de `GET /tienda`: el nombre comercial (encabezado de la revista) y el WhatsApp de la
 * vendedora (F9, para enviarle el pedido). El número no se guarda en el celular.
 */
@Injectable({ providedIn: 'root' })
export class ApiTiendaHttp implements ApiTienda {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async nombreComercial(): Promise<string | null> {
    return this.campo('nombreComercial');
  }

  async whatsapp(): Promise<string | null> {
    const numero = await this.campo('whatsapp');
    return numero !== null && /^\+593\d{9}$/.test(numero) ? numero : null;
  }

  private async campo(nombreCampo: 'nombreComercial' | 'whatsapp'): Promise<string | null> {
    let cuerpo: unknown;
    try {
      cuerpo = await firstValueFrom(this.http.get<unknown>(`${this.urlApi}/tienda`), {
        defaultValue: null,
      });
    } catch (error) {
      const convertido = convertirErrorHttp(error);
      if (convertido instanceof ErrorApi && convertido.estado === 404) return null;
      throw convertido;
    }
    if (typeof cuerpo !== 'object' || cuerpo === null) return null;
    const valor = (cuerpo as Record<string, unknown>)[nombreCampo];
    return typeof valor === 'string' && valor.trim().length > 0 ? valor.trim() : null;
  }
}
