import { Catalogo } from '../../dominio/catalogo';

/** Puerto de la API de catálogos (docs/contrato-api/catalogos.md). */
export interface ApiCatalogos {
  /** `GET /catalogos`: al Cliente, solo los VIGENTE de marcas activas. */
  listar(): Promise<readonly Catalogo[]>;
}
