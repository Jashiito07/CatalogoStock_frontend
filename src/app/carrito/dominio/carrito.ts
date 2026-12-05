import { Dinero } from '../../compartido/dominio/dinero';

/**
 * Carrito y guardados del Cliente (F5: RF-CAR-01 a RF-CAR-06; D-86 a D-89; contrato
 * carrito.md). Dominio puro: sin Angular, Ionic, Capacitor ni SQLite.
 */

/** D-87: de 1 a 99 unidades por producto; el stock lo revisa el servidor al crear el pedido. */
export const CANTIDAD_MINIMA = 1;
export const CANTIDAD_MAXIMA = 99;

/** Lleva una cantidad cualquiera al rango permitido (entera, de 1 a 99). */
export function limitarCantidad(cantidad: number): number {
  if (!Number.isFinite(cantidad)) return CANTIDAD_MINIMA;
  return Math.min(CANTIDAD_MAXIMA, Math.max(CANTIDAD_MINIMA, Math.trunc(cantidad)));
}

/** Copia del producto al agregarlo: permite mostrarlo aunque salga del catálogo (D-88). */
export interface CopiaProducto {
  readonly productoId: string;
  readonly nombre: string;
  readonly marcaId: string;
  readonly marcaNombre: string;
  /** Precio del momento en que se agregó o guardó. */
  readonly precio: Dinero;
}

export interface ItemCarrito extends CopiaProducto {
  readonly cantidad: number;
  readonly agregadoEn: string;
}

export interface ItemGuardado extends CopiaProducto {
  readonly guardadoEn: string;
}

/** Estado del producto en el servidor cuando ya no está en el catálogo guardado (D-88). */
export type DisponibilidadRemota =
  | 'DISPONIBLE'
  | 'AGOTADO'
  | 'PENDIENTE_REPOSICION'
  | 'NO_DISPONIBLE';

export interface EstadoRemoto {
  readonly disponibilidad: DisponibilidadRemota;
  /** `AAAA-MM-DD` o `null`. */
  readonly fechaReposicion: string | null;
}

/** Datos del producto en el catálogo guardado (fuente del precio actual, D-86). */
export interface ProductoEnCatalogo {
  readonly id: string;
  readonly precio: Dinero;
  readonly imagenUrl: string | null;
}

/** Un producto del carrito o de guardados con su situación actual. */
export interface Linea<T extends CopiaProducto> {
  readonly item: T;
  /** `false` si ya no está en el catálogo guardado: no suma al subtotal (D-88). */
  readonly disponible: boolean;
  /** Precio actual del catálogo; si no está disponible, el que tenía al agregarlo. */
  readonly precioActual: Dinero;
  /** D-86: el precio anterior si cambió; `null` si no cambió o no está disponible. */
  readonly precioAnterior: Dinero | null;
  /** Precio actual × cantidad (solo carrito; 0 si no está disponible). */
  readonly total: Dinero;
  readonly imagenUrl: string | null;
  /** Estado del servidor; `null` si no se consultó (sin conexión o disponible). */
  readonly remoto: EstadoRemoto | null;
}

function cantidadDe(item: CopiaProducto): number {
  return 'cantidad' in item && typeof item.cantidad === 'number' ? item.cantidad : 1;
}

/** Cruza los productos guardados con el catálogo local y el estado remoto. */
export function construirLineas<T extends CopiaProducto>(
  items: readonly T[],
  catalogo: ReadonlyMap<string, ProductoEnCatalogo>,
  remotos: ReadonlyMap<string, EstadoRemoto> = new Map(),
): Linea<T>[] {
  return items.map((item) => {
    const actual = catalogo.get(item.productoId);
    if (actual === undefined) {
      return {
        item,
        disponible: false,
        precioActual: item.precio,
        precioAnterior: null,
        total: Dinero.cero(),
        imagenUrl: null,
        remoto: remotos.get(item.productoId) ?? null,
      };
    }
    return {
      item,
      disponible: true,
      precioActual: actual.precio,
      precioAnterior: actual.precio.igualA(item.precio) ? null : item.precio,
      total: actual.precio.multiplicar(cantidadDe(item)),
      imagenUrl: actual.imagenUrl,
      remoto: null,
    };
  });
}

export interface ResumenCarrito {
  /** Suma exacta de los productos disponibles (CA-13). */
  readonly subtotal: Dinero;
  /** Unidades de los productos disponibles (contador del carrito, RNF-12). */
  readonly unidades: number;
  readonly hayNoDisponibles: boolean;
  readonly hayCambiosDePrecio: boolean;
}

export function resumir(lineas: readonly Linea<ItemCarrito>[]): ResumenCarrito {
  let subtotal = Dinero.cero();
  let unidades = 0;
  for (const linea of lineas) {
    if (!linea.disponible) continue;
    subtotal = subtotal.sumar(linea.total);
    unidades += linea.item.cantidad;
  }
  return {
    subtotal,
    unidades,
    hayNoDisponibles: lineas.some((l) => !l.disponible),
    hayCambiosDePrecio: lineas.some((l) => l.precioAnterior !== null),
  };
}

/** Productos que hay que consultar al servidor: los que no están en el catálogo guardado. */
export function idsSinCatalogo(
  items: readonly CopiaProducto[],
  catalogo: ReadonlyMap<string, ProductoEnCatalogo>,
): string[] {
  return [...new Set(items.filter((i) => !catalogo.has(i.productoId)).map((i) => i.productoId))];
}

const FORMATO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** RN-10 / CA-09: «No disponible por ahora», con la fecha estimada si el servidor la dio. */
export function textoNoDisponible(remoto: EstadoRemoto | null): string {
  const partes = FORMATO_FECHA.exec(remoto?.fechaReposicion ?? '');
  if (remoto?.disponibilidad === 'PENDIENTE_REPOSICION' && partes !== null) {
    return `No disponible por ahora. Vuelve aprox. el ${partes[3]}/${partes[2]}/${partes[1]}.`;
  }
  if (remoto?.disponibilidad === 'PENDIENTE_REPOSICION') {
    return 'No disponible por ahora. El vendedor ya pidió más unidades.';
  }
  if (remoto?.disponibilidad === 'DISPONIBLE') {
    return 'Disponible de nuevo. Actualiza el catálogo para verlo con su precio.';
  }
  return 'No disponible por ahora.';
}
