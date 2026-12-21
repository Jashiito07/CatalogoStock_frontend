import { Dinero } from '../../compartido/dominio/dinero';

/**
 * D-137, D-173: promoción por productos iguales. Solo entre unidades del mismo producto (la misma línea del
 * carrito) y solo en la 2.ª, aunque lleve más: stock 10 %, revista 5 %, revista en oferta 2x1 o
 * SET de combinación 2 %. Aquí solo se estima para mostrarla: el servidor la calcula al recibir el
 * pedido (RN-07). TypeScript puro (RNF-14).
 */
export const PROMOCION_STOCK = 10;
export const PROMOCION_REVISTA = 5;
export const PROMOCION_REVISTA_OFERTA = 2;

/** De dónde viene la línea: stock, revista, o revista que ya es oferta 2x1 o SET. */
export type OrigenPromocion = 'STOCK' | 'REVISTA' | 'REVISTA_OFERTA';

/** Una línea por encargo es oferta si es un SET de combinación (2 códigos) o una oferta 2x1. */
export function origenDeEncargo(codigos: readonly string[], dosPorUno: boolean): OrigenPromocion {
  return codigos.length > 1 || dosPorUno ? 'REVISTA_OFERTA' : 'REVISTA';
}

export function porcentajePromocion(origen: OrigenPromocion): number {
  return origen === 'STOCK' ? PROMOCION_STOCK : origen === 'REVISTA' ? PROMOCION_REVISTA : PROMOCION_REVISTA_OFERTA;
}

/** Una línea del carrito para estimar su promoción. */
export interface LineaParaPromocion {
  readonly precio: Dinero;
  readonly cantidad: number;
  readonly origen: OrigenPromocion;
}

/** Lo que descuenta la promoción en una línea: el porcentaje de una unidad, si lleva dos o más. */
export function descuentoPromocion(linea: LineaParaPromocion): Dinero {
  if (linea.cantidad < 2) return Dinero.cero();
  return linea.precio.porcentaje(porcentajePromocion(linea.origen));
}

/** Suma de las promociones del carrito. */
export function descuentoPromociones(lineas: readonly LineaParaPromocion[]): Dinero {
  return lineas.reduce((suma, linea) => suma.sumar(descuentoPromocion(linea)), Dinero.cero());
}

/** Una fila del ejemplo de «Entiende el desct. por promo»: con 1 y con 2 unidades. */
export interface EjemploPromocion {
  readonly porcentaje: number;
  readonly unaUnidad: Dinero;
  readonly dosUnidades: Dinero;
  readonly dosConPromocion: Dinero;
  readonly descuentoDos: Dinero;
}

/** El ejemplo del aviso, con el precio de un producto real del carrito (o uno de referencia). */
export function ejemploPromocion(precio: Dinero, origen: OrigenPromocion): EjemploPromocion {
  const dosUnidades = precio.multiplicar(2);
  const descuentoDos = descuentoPromocion({ precio, cantidad: 2, origen });
  return {
    porcentaje: porcentajePromocion(origen),
    unaUnidad: precio,
    dosUnidades,
    dosConPromocion: dosUnidades.restarHastaCero(descuentoDos),
    descuentoDos,
  };
}
