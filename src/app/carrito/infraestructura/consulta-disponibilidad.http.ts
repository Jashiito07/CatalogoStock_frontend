import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/compartido.providers';
import { ConsultaDisponibilidad } from '../aplicacion/puertos/carrito.puertos';
import { DisponibilidadRemota, EstadoRemoto } from '../dominio/carrito';

export const RUTA_DISPONIBILIDAD = '/inventario/disponibilidad';
/** Máximo de ids por consulta (contrato carrito.md). */
export const MAXIMO_IDS = 100;

const DISPONIBILIDADES: readonly DisponibilidadRemota[] = [
  'DISPONIBLE',
  'AGOTADO',
  'PENDIENTE_REPOSICION',
  'NO_DISPONIBLE',
];

interface RespuestaDisponibilidad {
  readonly elementos: readonly { id: unknown; disponibilidad: unknown; fechaReposicion: unknown }[];
}

/** `GET /inventario/disponibilidad?ids=…` (D-88). Solo estado y fecha: nunca stock ni precio. */
@Injectable({ providedIn: 'root' })
export class ConsultaDisponibilidadHttp implements ConsultaDisponibilidad {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  async consultar(ids: readonly string[]): Promise<ReadonlyMap<string, EstadoRemoto>> {
    const estados = new Map<string, EstadoRemoto>();
    for (let inicio = 0; inicio < ids.length; inicio += MAXIMO_IDS) {
      const lote = ids.slice(inicio, inicio + MAXIMO_IDS);
      const respuesta = await firstValueFrom(
        this.http.get<RespuestaDisponibilidad>(`${this.urlApi}${RUTA_DISPONIBILIDAD}`, {
          params: { ids: lote.join(',') },
        }),
      );
      for (const elemento of respuesta.elementos ?? []) {
        if (typeof elemento.id !== 'string') continue;
        const disponibilidad = DISPONIBILIDADES.includes(elemento.disponibilidad as DisponibilidadRemota)
          ? (elemento.disponibilidad as DisponibilidadRemota)
          : 'NO_DISPONIBLE';
        estados.set(elemento.id, {
          disponibilidad,
          fechaReposicion: typeof elemento.fechaReposicion === 'string' ? elemento.fechaReposicion : null,
        });
      }
    }
    return estados;
  }
}
