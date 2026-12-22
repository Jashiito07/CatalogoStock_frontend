import { CodigoEncargo, formanDosPorUno, formanUnSet, nombreConTono, nombreDelDosPorUno, nombreDelSet, regaloDe } from '../../catalogos/dominio/codigo-encargo';
import { Dinero } from '../../compartido/dominio/dinero';
import { limitarCantidad, Linea, ItemCarrito, ResumenCarrito, resumir } from './carrito';

/**
 * Encargos del carrito (F5b: D-91, D-93 a D-95, D-103, D-109, D-111). Lo pedido por código del
 * PDF de la marca va en la sección «Por encargo». Un encargo es un código o, en un SET de
 * combinación o una oferta 2x1 (D-171), los dos códigos juntos en una sola línea y a un solo
 * precio. Dominio puro.
 */

export interface ItemEncargo {
  /** `<catalogoId>:<código>` o `<catalogoId>:<código 1>+<código 2>`. */
  readonly clave: string;
  readonly catalogoId: string;
  readonly marcaId: string;
  readonly marcaNombre: string;
  /** Uno, o dos en un SET de combinación (parte 1 primero) o en una oferta 2x1. */
  readonly codigos: readonly string[];
  readonly nombre: string;
  /** Precio del momento en que se agregó (D-86 compara con este). */
  readonly precio: Dinero;
  readonly precioNormal: Dinero | null;
  readonly dosPorUno: boolean;
  readonly cantidad: number;
  readonly agregadoEn: string;
}

/** Un encargo del carrito con su situación en el índice actual. */
export interface LineaEncargo {
  readonly item: ItemEncargo;
  /** `false` si algún código ya no está en el catálogo vigente: no suma al subtotal. */
  readonly disponible: boolean;
  readonly precioActual: Dinero;
  readonly precioNormalActual: Dinero | null;
  /** D-182: lo que trae gratis según la revista vigente (uno por unidad). */
  readonly regalo?: string | null;
  /** D-86: el precio anterior si cambió; `null` si no cambió o no está disponible. */
  readonly precioAnterior: Dinero | null;
  readonly total: Dinero;
}

export function claveDeEncargo(catalogoId: string, codigos: readonly string[]): string {
  return `${catalogoId}:${codigos.join('+')}`;
}

/** Crea el encargo de un código suelto, de un SET de combinación o del 1.º y el 2.º de una oferta 2x1. */
export function crearEncargo(
  codigo: CodigoEncargo,
  otra: CodigoEncargo | null,
  agregadoEn: string,
): ItemEncargo {
  if (codigo.combinacion !== null && (otra === null || !formanUnSet(codigo, otra))) {
    throw new Error('Este producto viene en un SET: falta el código de la otra parte.');
  }
  const esDosPorUno = codigo.dosPorUno && codigo.combinacion === null;
  if (esDosPorUno && (otra === null || !formanDosPorUno(codigo, otra))) {
    throw new Error('Esta oferta es 2x1: falta elegir el segundo producto.');
  }
  // D-171: «Mango + Berry» y «Berry + Mango» son lo mismo: siempre en el orden de los códigos.
  const primeroElegido = esDosPorUno ? otra === null || codigo.codigo <= otra.codigo : codigo.combinacion?.parte === 1;
  const partes = otra === null ? [codigo] : primeroElegido ? [codigo, otra] : [otra, codigo];
  const codigos = partes.map((c) => c.codigo);
  return {
    clave: claveDeEncargo(codigo.catalogoId, codigos),
    catalogoId: codigo.catalogoId,
    marcaId: codigo.marcaId,
    marcaNombre: codigo.marcaNombre,
    codigos,
    nombre:
      otra === null
        ? nombreConTono(codigo)
        : esDosPorUno
          ? nombreDelDosPorUno(partes[0], partes[1])
          : nombreDelSet(codigo, otra),
    precio: codigo.precio,
    precioNormal: codigo.precioNormal,
    dosPorUno: codigo.dosPorUno,
    cantidad: 1,
    agregadoEn,
  };
}

/** Clave de búsqueda de un código en el índice. */
export function claveDeCodigo(catalogoId: string, codigo: string): string {
  return `${catalogoId}:${codigo}`;
}

/** El código del índice que fija el precio actual del encargo; `null` si ya no vale. */
function vigenteDe(item: ItemEncargo, indice: ReadonlyMap<string, CodigoEncargo>): CodigoEncargo | null {
  const actuales = item.codigos.map((c) => indice.get(claveDeCodigo(item.catalogoId, c)));
  const [primero, segundo] = actuales;
  if (primero === undefined || actuales.some((c) => c === undefined)) return null;
  if (item.codigos.length === 1) return primero.combinacion === null ? primero : null;
  return segundo !== undefined && (formanUnSet(primero, segundo) || formanDosPorUno(primero, segundo)) ? primero : null;
}

/** D-182: el regalo de los códigos del encargo; `null` si no trae nada. */
function regaloDelEncargo(item: ItemEncargo, indice: ReadonlyMap<string, CodigoEncargo>): string | null {
  const regalos = item.codigos.flatMap((c) => {
    const codigo = indice.get(claveDeCodigo(item.catalogoId, c));
    return (codigo && regaloDe(codigo)) ?? [];
  });
  return regalos.join(' + ') || null;
}

/** Cruza los encargos guardados con el índice actual del celular. */
export function construirLineasEncargo(
  items: readonly ItemEncargo[],
  indice: ReadonlyMap<string, CodigoEncargo>,
): LineaEncargo[] {
  return items.map((item) => {
    const actual = vigenteDe(item, indice);
    if (actual === null) {
      return {
        item,
        disponible: false,
        precioActual: item.precio,
        precioNormalActual: item.precioNormal,
        precioAnterior: null,
        total: Dinero.cero(),
      };
    }
    return {
      item,
      disponible: true,
      precioActual: actual.precio,
      precioNormalActual: actual.precioNormal,
      regalo: regaloDelEncargo(item, indice),
      precioAnterior: actual.precio.igualA(item.precio) ? null : item.precio,
      total: actual.precio.multiplicar(limitarCantidad(item.cantidad)),
    };
  });
}

export interface ResumenEncargos {
  readonly subtotal: Dinero;
  readonly unidades: number;
  readonly hayNoDisponibles: boolean;
  readonly hayCambiosDePrecio: boolean;
}

export function resumirEncargos(lineas: readonly LineaEncargo[]): ResumenEncargos {
  const disponibles = lineas.filter((l) => l.disponible);
  return {
    subtotal: Dinero.total(disponibles.map((l) => l.total)),
    unidades: disponibles.reduce((suma, l) => suma + l.item.cantidad, 0),
    hayNoDisponibles: lineas.some((l) => !l.disponible),
    hayCambiosDePrecio: lineas.some((l) => l.precioAnterior !== null),
  };
}

/** D-95: un solo carrito con las dos secciones y el total de las dos. */
export interface ResumenDosSecciones {
  readonly inmediata: ResumenCarrito;
  readonly encargo: ResumenEncargos;
  readonly total: Dinero;
  /** Unidades de las dos secciones: el número de la insignia (RNF-12). */
  readonly unidades: number;
}

export function resumirDosSecciones(
  stock: readonly Linea<ItemCarrito>[],
  encargos: readonly LineaEncargo[],
): ResumenDosSecciones {
  const inmediata = resumir(stock);
  const encargo = resumirEncargos(encargos);
  return {
    inmediata,
    encargo,
    total: inmediata.subtotal.sumar(encargo.subtotal),
    unidades: inmediata.unidades + encargo.unidades,
  };
}
