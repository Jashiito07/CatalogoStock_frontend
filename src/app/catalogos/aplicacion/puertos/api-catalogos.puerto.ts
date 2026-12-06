import { Catalogo } from '../../dominio/catalogo';
import { CodigoRemoto } from '../../dominio/codigo-encargo';

/** Puerto de la API de catálogos (docs/contrato-api/catalogos.md). */
export interface ApiCatalogos {
  /** `GET /catalogos`: al Cliente, solo los VIGENTE de marcas activas. */
  listar(): Promise<readonly Catalogo[]>;
  /** `GET /catalogos/{id}/codigos`: al Cliente, solo los códigos con precio (D-91). */
  listarCodigos(catalogoId: string): Promise<readonly CodigoRemoto[]>;
}
