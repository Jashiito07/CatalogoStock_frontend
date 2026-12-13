import { Conectividad } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import { Album } from '../dominio/fidelidad';

/** `GET /fidelidad` (contrato fidelidad.md). */
export interface ApiFidelidad {
  consultar(): Promise<Album>;
}

/** Última copia del álbum en el celular (tabla local `metadatos`), para verlo sin conexión. */
export interface AlmacenFidelidad {
  leer(usuarioId: string): Promise<Album | null>;
  guardar(usuarioId: string, album: Album): Promise<void>;
}

export interface ResultadoFidelidad {
  readonly album: Album | null;
  /** `false` si el álbum es la copia guardada (sin conexión o el servidor no respondió). */
  readonly enLinea: boolean;
}

/**
 * D-101: el álbum del Cliente. Con conexión lo trae del servidor y guarda una copia; sin conexión
 * muestra la última copia (puede estar desactualizada: el servidor decide al recibir el pedido).
 */
export class GestionFidelidad {
  constructor(
    private readonly api: ApiFidelidad,
    private readonly almacen: AlmacenFidelidad,
    private readonly conectividad: Conectividad,
  ) {}

  async consultar(usuarioId: string): Promise<ResultadoFidelidad> {
    if (await this.conectividad.estaConectado().catch(() => false)) {
      try {
        const album = await this.api.consultar();
        // La copia se guarda en segundo plano: el álbum se muestra sin esperar a la base local, que
        // al abrir la app puede estar ocupada.
        void this.almacen.guardar(usuarioId, album).catch(() => undefined);
        return { album, enLinea: true };
      } catch {
        // Se sigue con la copia guardada.
      }
    }
    return { album: await this.almacen.leer(usuarioId).catch(() => null), enLinea: false };
  }
}
