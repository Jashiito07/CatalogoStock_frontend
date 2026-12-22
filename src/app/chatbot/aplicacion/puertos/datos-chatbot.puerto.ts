import { Ficha } from '../../dominio/ficha';
import { MarcaConocida } from '../../dominio/pregunta';

export interface DatosGuardados {
  /** Cambia con cada descarga: mientras no cambie, no se vuelve a leer todo. */
  readonly version: string;
  readonly fichas: readonly Ficha[];
  readonly marcas: readonly MarcaConocida[];
}

/** Datos con los que responde el chatbot: siempre los guardados en el celular (RF-BOT-02, RN-13). */
export interface DatosChatbot {
  /** `null` si nunca se descargó nada. */
  version(): Promise<string | null>;
  leer(): Promise<Omit<DatosGuardados, 'version'>>;
  /**
   * CA-09, D-75: productos del carrito y de Guardados que ya no están disponibles, con su fecha de
   * reposición si hay conexión.
   */
  noDisponibles(): Promise<readonly Ficha[]>;
  /** Un producto en stock por su id, o `null`. */
  producto(id: string): Promise<Ficha | null>;
}
