import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { BaseDatosLocal } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { URL_API } from '../../compartido/compartido.providers';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { convertirErrorHttp } from '../../compartido/infraestructura/error-http';
import { AlmacenFidelidad, ApiFidelidad } from '../aplicacion/gestion-fidelidad';
import { Album, esAlbum } from '../dominio/fidelidad';

/** Adaptador HTTP de `GET /fidelidad`. El token lo agrega el interceptor. */
@Injectable({ providedIn: 'root' })
export class ApiFidelidadHttp implements ApiFidelidad {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async consultar(): Promise<Album> {
    let cuerpo: unknown;
    try {
      cuerpo = await firstValueFrom(this.http.get<unknown>(`${this.urlApi}/fidelidad`));
    } catch (error) {
      throw convertirErrorHttp(error);
    }
    if (!esAlbum(cuerpo)) throw new ErrorApi(500, 'ERROR_INTERNO', 'Respuesta inesperada del servidor.');
    return cuerpo;
  }
}

/** Clave de `metadatos` por cuenta: el álbum de una cuenta no se muestra a otra en el mismo celular. */
export const claveAlbum = (usuarioId: string) => `fidelidad:${usuarioId}`;

/** Copia del álbum en la tabla local `metadatos` (JSON, sin datos personales). */
export class AlmacenFidelidadSqlite implements AlmacenFidelidad {
  constructor(private readonly baseDatos: BaseDatosLocal) {}

  async leer(usuarioId: string): Promise<Album | null> {
    const [fila] = await this.baseDatos.consultar<{ valor: string }>('SELECT valor FROM metadatos WHERE clave = ?', [
      claveAlbum(usuarioId),
    ]);
    if (fila === undefined) return null;
    try {
      const album: unknown = JSON.parse(fila.valor);
      return esAlbum(album) ? album : null;
    } catch {
      return null;
    }
  }

  async guardar(usuarioId: string, album: Album): Promise<void> {
    await this.baseDatos.ejecutar('INSERT OR REPLACE INTO metadatos (clave, valor) VALUES (?, ?)', [
      claveAlbum(usuarioId),
      JSON.stringify(album),
    ]);
  }
}
