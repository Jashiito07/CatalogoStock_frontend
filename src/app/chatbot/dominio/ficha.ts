import { Dinero } from '../../compartido/dominio/dinero';

/** De dónde sale el dato: el inventario del Vendedor, el catálogo de la marca o un agotado del Cliente. */
export type OrigenFicha = 'STOCK' | 'ENCARGO' | 'NO_DISPONIBLE';

/** Un producto tal como está guardado en el celular. El chatbot solo repite estos datos (RN-13). */
export interface Ficha {
  readonly origen: OrigenFicha;
  /** Id del producto (stock o no disponible) o `catalogo/codigo` (encargo). */
  readonly clave: string;
  readonly nombre: string;
  readonly marcaId: string;
  readonly marcaNombre: string;
  /** `null` en un producto no disponible: el precio guardado puede ser viejo. */
  readonly precio: Dinero | null;
  readonly precioNormal: Dinero | null;
  readonly descripcion: string;
  /** Solo por encargo (D-96: los productos en stock no llevan código para el Cliente). */
  readonly codigo: string | null;
  readonly catalogoId: string | null;
  readonly catalogoNombre: string | null;
  readonly pagina: number | null;
  /** 2x1 o SET: cómo se pide. */
  readonly nota: string | null;
  /** Solo `NO_DISPONIBLE`: estado y fecha estimada de reposición (CA-09, RN-10). */
  readonly estado: string | null;
}
