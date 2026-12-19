import { Catalogo } from '../../dominio/catalogo';
import { CodigoRemoto } from '../../dominio/codigo-encargo';
import { IndicePaginas } from '../../dominio/revista';

/** Puerto de la API de catálogos (docs/contrato-api/catalogos.md). */
export interface ApiCatalogos {
  /** `GET /catalogos`: al Cliente, solo los VIGENTE de marcas activas. */
  listar(): Promise<readonly Catalogo[]>;
  /** `GET /catalogos/{id}/codigos`: al Cliente, solo los códigos con precio (D-91). */
  listarCodigos(catalogoId: string): Promise<readonly CodigoRemoto[]>;
  /** D-119: `GET /catalogos/{id}/paginas`, el índice de páginas de la revista. */
  listarPaginas(catalogoId: string): Promise<IndicePaginas>;
  /**
   * D-119: la imagen WebP de una página, descargada con la sesión.
   * @param url ruta del índice (`/api/v1/catalogos/<id>/paginas/<n>…`); solo del mismo servidor.
   */
  imagenPagina(url: string): Promise<Blob>;
}
