import { SentenciaSql } from '../../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { CopiaProducto, EstadoRemoto, ItemCarrito, ItemGuardado, ProductoEnCatalogo } from '../../dominio/carrito';
import { ItemEncargo } from '../../dominio/encargo';

/** Carrito y guardados en SQLite, separados por cuenta (D-89). Sobreviven al cierre (RNF-08). */
export interface RepositorioCarrito {
  listarCarrito(usuarioId: string): Promise<ItemCarrito[]>;
  listarGuardados(usuarioId: string): Promise<ItemGuardado[]>;
  /** Crea el producto en el carrito o reemplaza su cantidad. */
  guardarEnCarrito(usuarioId: string, item: ItemCarrito, ahora: string): Promise<void>;
  quitarDelCarrito(usuarioId: string, productoId: string): Promise<void>;
  /** APP-05: lo mismo que `quitarDelCarrito`, para la transacción que guarda el pedido. */
  sentenciaQuitarDelCarrito(usuarioId: string, productoId: string): SentenciaSql;
  /** Guarda para después (si ya estaba, no hace nada). */
  guardarParaDespues(usuarioId: string, item: ItemGuardado): Promise<void>;
  quitarGuardado(usuarioId: string, productoId: string): Promise<void>;
  /** Del carrito a guardados en una sola transacción. */
  moverAGuardados(usuarioId: string, item: ItemGuardado): Promise<void>;
  /** De guardados al carrito en una sola transacción. */
  moverAlCarrito(usuarioId: string, item: ItemCarrito, ahora: string): Promise<void>;
  /** F5b: los encargos del carrito (sección «Por encargo», D-95). */
  listarEncargos(usuarioId: string): Promise<ItemEncargo[]>;
  /** Crea el encargo o reemplaza su cantidad (conserva el precio y la fecha con que se agregó). */
  guardarEncargo(usuarioId: string, item: ItemEncargo, ahora: string): Promise<void>;
  quitarEncargo(usuarioId: string, clave: string): Promise<void>;
  sentenciaQuitarEncargo(usuarioId: string, clave: string): SentenciaSql;
  /** D-180: cuándo se tocó por última vez el carrito (las dos secciones); `null` si está vacío. */
  ultimoCambio(usuarioId: string): Promise<string | null>;
  /** D-180: cuándo tocó «Ahora no» en el recordatorio. */
  recordatorioSilenciadoEn(usuarioId: string): Promise<string | null>;
  silenciarRecordatorio(usuarioId: string, ahora: string): Promise<void>;
  /** D-89: borra todo lo de la cuenta (al eliminarla). */
  borrarDeCuenta(usuarioId: string): Promise<void>;
}

/** Producto del catálogo guardado con lo necesario para copiarlo al carrito. */
export interface ProductoParaCarrito extends ProductoEnCatalogo {
  readonly copia: Omit<CopiaProducto, 'precio'>;
}

/** El catálogo descargado en el celular (F4): fuente del precio actual (D-86). */
export interface CatalogoParaCarrito {
  buscar(ids: readonly string[]): Promise<ReadonlyMap<string, ProductoParaCarrito>>;
}

/** `GET /inventario/disponibilidad` (D-88). Requiere conexión. */
export interface ConsultaDisponibilidad {
  consultar(ids: readonly string[]): Promise<ReadonlyMap<string, EstadoRemoto>>;
}
