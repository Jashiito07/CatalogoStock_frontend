import { ConsultaProductos, PaginaProductos } from '../../dominio/consulta';
import { Marca } from '../../dominio/marca';
import { Producto } from '../../dominio/producto';

/** Catálogo completo tal como se guarda en el dispositivo (D-79). */
export interface CatalogoDescargado {
  readonly marcas: readonly Marca[];
  /** En el orden del servidor. */
  readonly productos: readonly Producto[];
  /** Fecha ISO de la descarga. */
  readonly actualizadoEn: string;
}

/** Catálogo guardado en SQLite (RF-SIN-01). Lee sin conexión; se reemplaza completo. */
export interface CatalogoLocal {
  /** Reemplaza todo lo guardado en una sola transacción: si falla, queda lo anterior. */
  reemplazar(catalogo: CatalogoDescargado): Promise<void>;
  listarMarcas(): Promise<readonly Marca[]>;
  /** Busca y pagina en el dispositivo (RF-CAT-02, RF-CAT-03, RNF-09). */
  buscar(consulta: ConsultaProductos): Promise<PaginaProductos>;
  /** Todos los productos guardados (para las fotos). */
  listarTodos(): Promise<readonly Producto[]>;
  /** F5 / D-88: los productos guardados con esos ids (los que no están se omiten). */
  buscarPorIds(ids: readonly string[]): Promise<readonly Producto[]>;
  /** D-90: el producto de esa marca con ese código (normalizado), o `null`. */
  buscarPorCodigo(marcaId: string, codigo: string): Promise<Producto | null>;
  /** Fecha ISO de la última descarga, o `null` si nunca se descargó. */
  actualizadoEn(): Promise<string | null>;
}

/** Fotos guardadas en el dispositivo (D-80). En el navegador no se guarda nada. */
export interface FotosLocales {
  /** `false` en el navegador: se usan las fotos del servidor (y la caché del navegador). */
  readonly guardaEnDispositivo: boolean;
  /** Descarga y guarda la foto si aún no está; no falla si ya estaba. */
  guardar(urlRemota: string): Promise<void>;
  /** Para las fotos ya guardadas, la fuente que puede mostrar un `<img>`. */
  resolver(urlsRemotas: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** Borra las fotos guardadas que ya no están en la lista. */
  conservarSolo(urlsRemotas: readonly string[]): Promise<void>;
}
