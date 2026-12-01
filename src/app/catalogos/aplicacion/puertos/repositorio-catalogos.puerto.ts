import { CatalogoDescargado } from '../../dominio/catalogo';

/** Fichas de los catálogos descargados en el teléfono (tabla local `catalogos_descargados`). */
export interface RepositorioCatalogosDescargados {
  /** Ordenados por marca y luego por fecha de publicación, del más nuevo al más viejo. */
  listar(): Promise<CatalogoDescargado[]>;
  /** Inserta o reemplaza la ficha (descargar de nuevo no duplica). */
  guardar(catalogo: CatalogoDescargado): Promise<void>;
  borrar(id: string): Promise<void>;
}
