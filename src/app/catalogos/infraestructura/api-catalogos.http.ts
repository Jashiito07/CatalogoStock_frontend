import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { Catalogo, esCatalogo } from '../dominio/catalogo';

/** Rutas del contrato de catálogos (relativas a `/api/v1`). */
export const RUTAS_CATALOGOS = {
  catalogos: '/catalogos',
} as const;

function respuestaInvalida(): ErrorApi {
  return new ErrorApi(500, 'ERROR_INTERNO', 'Respuesta inesperada del servidor.');
}

/**
 * Convierte la ruta del PDF (`/api/v1/catalogos/<id>/archivo`) en una URL completa con el
 * servidor de la API. Una URL que ya es absoluta se deja igual.
 */
export function resolverUrlArchivo(urlApi: string, ruta: string): string {
  if (/^https?:\/\//iu.test(ruta)) return ruta;
  const origen = new URL(urlApi).origin;
  return `${origen}${ruta.startsWith('/') ? '' : '/'}${ruta}`;
}

/** Adaptador HTTP de `GET /catalogos` (docs/contrato-api/catalogos.md). */
@Injectable({ providedIn: 'root' })
export class ApiCatalogosHttp implements ApiCatalogos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async listar(): Promise<readonly Catalogo[]> {
    let cuerpo: unknown;
    try {
      cuerpo = await firstValueFrom(
        this.http.get<unknown>(`${this.urlApi}${RUTAS_CATALOGOS.catalogos}`),
        { defaultValue: null },
      );
    } catch (error) {
      throw convertirErrorHttp(error);
    }
    if (typeof cuerpo !== 'object' || cuerpo === null) throw respuestaInvalida();
    const elementos = (cuerpo as Record<string, unknown>)['elementos'];
    if (!Array.isArray(elementos) || !elementos.every(esCatalogo)) throw respuestaInvalida();
    return elementos;
  }
}
