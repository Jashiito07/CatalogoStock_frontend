import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { Catalogo, esCatalogo, esIdCatalogo } from '../dominio/catalogo';
import { CodigoRemoto, esCodigoRemoto } from '../dominio/codigo-encargo';
import { esIndicePaginas, IndicePaginas } from '../dominio/revista';

/** Rutas del contrato de catálogos (relativas a `/api/v1`). */
export const RUTAS_CATALOGOS = {
  catalogos: '/catalogos',
} as const;

function respuestaInvalida(): ErrorApi {
  return new ErrorApi(500, 'ERROR_INTERNO', 'Respuesta inesperada del servidor.');
}

/**
 * Convierte la ruta del PDF (`/api/v1/catalogos/<id>/archivo`) en una URL completa con el
 * servidor de la API.
 *
 * S-14 (auditoría E3): la descarga lleva el token de la sesión, así que solo se acepta una
 * URL del **mismo origen** que la API. Una URL de otro servidor (también `//otro.host/…`) se
 * rechaza como respuesta inesperada: el token nunca sale hacia otro host.
 */
export function resolverUrlArchivo(urlApi: string, ruta: string): string {
  const origen = new URL(urlApi).origin;
  let url: URL;
  try {
    url = new URL(ruta, `${origen}/`);
  } catch {
    throw respuestaInvalida();
  }
  if (url.origin !== origen) throw respuestaInvalida();
  return url.toString();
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
    // Un servidor anterior a D-119 no manda `paginas`: queda en `null` (sin revista).
    return elementos.map((c) => ({ ...c, paginas: c.paginas ?? null }));
  }

  async listarCodigos(catalogoId: string): Promise<readonly CodigoRemoto[]> {
    if (!esIdCatalogo(catalogoId)) throw respuestaInvalida();
    let cuerpo: unknown;
    try {
      cuerpo = await firstValueFrom(
        this.http.get<unknown>(`${this.urlApi}${RUTAS_CATALOGOS.catalogos}/${catalogoId}/codigos`),
        { defaultValue: null },
      );
    } catch (error) {
      throw convertirErrorHttp(error);
    }
    if (typeof cuerpo !== 'object' || cuerpo === null) throw respuestaInvalida();
    const elementos = (cuerpo as Record<string, unknown>)['elementos'];
    if (!Array.isArray(elementos)) throw respuestaInvalida();
    // Un elemento raro no tumba todo el índice: se descarta (el servidor verifica al pedir, RN-07).
    return elementos.filter(esCodigoRemoto);
  }

  async listarPaginas(catalogoId: string): Promise<IndicePaginas> {
    if (!esIdCatalogo(catalogoId)) throw respuestaInvalida();
    let cuerpo: unknown;
    try {
      cuerpo = await firstValueFrom(
        this.http.get<unknown>(`${this.urlApi}${RUTAS_CATALOGOS.catalogos}/${catalogoId}/paginas`),
        { defaultValue: null },
      );
    } catch (error) {
      throw convertirErrorHttp(error);
    }
    if (!esIndicePaginas(cuerpo)) throw respuestaInvalida();
    return cuerpo;
  }

  async imagenPagina(url: string): Promise<Blob> {
    // S-14: la imagen lleva el token de la sesión; solo se pide al mismo servidor de la API.
    const completa = resolverUrlArchivo(this.urlApi, url);
    try {
      return await firstValueFrom(this.http.get(completa, { responseType: 'blob' }));
    } catch (error) {
      throw convertirErrorHttp(error);
    }
  }
}
