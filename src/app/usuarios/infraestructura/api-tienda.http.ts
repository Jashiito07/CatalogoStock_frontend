import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiTienda } from '../aplicacion/puertos/api-tienda.puerto';

/**
 * Adaptador HTTP de `GET /tienda`. Solo se usa el nombre comercial: el número de WhatsApp no se
 * guarda ni se muestra aquí (llega con F9).
 */
@Injectable({ providedIn: 'root' })
export class ApiTiendaHttp implements ApiTienda {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async nombreComercial(): Promise<string | null> {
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
    const nombre = (cuerpo as Record<string, unknown>)['nombreComercial'];
    return typeof nombre === 'string' && nombre.trim().length > 0 ? nombre.trim() : null;
  }
}
