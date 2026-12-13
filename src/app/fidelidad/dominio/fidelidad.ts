import { Dinero } from '../../compartido/dominio/dinero';

/**
 * Programa de fidelidad del Cliente (FID; contrato fidelidad.md; D-97 a D-102, D-126 a D-129).
 * TypeScript puro (RNF-14). Las reglas las aplica el servidor (RN-07); aquí solo se muestran.
 */

export const FICHAS_POR_PREMIO = 5;

export type EstadoPremio = 'DISPONIBLE' | 'RESERVADO';

/** `GET /fidelidad`: el álbum del Cliente. */
export interface Album {
  readonly activo: boolean;
  readonly fichasPorPremio: number;
  /** Fichas del álbum actual (o del siguiente, si hay un premio sin usar, D-127). */
  readonly fichas: number;
  readonly premio: { readonly estado: EstadoPremio; readonly pedidoId: string | null } | null;
}

export function esAlbum(valor: unknown): valor is Album {
  if (typeof valor !== 'object' || valor === null) return false;
  const a = valor as Record<string, unknown>;
  const premio = a['premio'] as Record<string, unknown> | null | undefined;
  const entero = (v: unknown, max: number) => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max;
  return (
    typeof a['activo'] === 'boolean' &&
    entero(a['fichasPorPremio'], 20) &&
    (a['fichasPorPremio'] as number) > 0 &&
    entero(a['fichas'], a['fichasPorPremio'] as number) &&
    (premio === null ||
      (typeof premio === 'object' &&
        premio !== undefined &&
        (premio['estado'] === 'DISPONIBLE' || premio['estado'] === 'RESERVADO') &&
        (premio['pedidoId'] === null || typeof premio['pedidoId'] === 'string')))
  );
}

/** D-99 / D-128: se puede usar el premio al pedir (programa encendido y premio disponible). */
export function puedeUsarPremio(album: Album | null): boolean {
  return album !== null && album.activo && album.premio?.estado === 'DISPONIBLE';
}

/** D-100: porcentajes fijos (D-102). */
export const PORCENTAJE_UNA_UNIDAD = 35;
export const PORCENTAJE_VARIAS_UNIDADES = 50;

export interface UnidadesConPrecio {
  readonly precio: Dinero;
  readonly cantidad: number;
}

/**
 * D-100, solo para mostrar: con 1 unidad, 35 % de esa unidad; con 2 o más, 50 % de una unidad del
 * producto más barato. El descuento final lo calcula el servidor al recibir el pedido.
 */
export function descuentoEstimado(lineas: readonly UnidadesConPrecio[]): Dinero {
  const conUnidades = lineas.filter((l) => l.cantidad > 0);
  const unidades = conUnidades.reduce((suma, l) => suma + l.cantidad, 0);
  if (unidades === 0) return Dinero.cero();
  const masBarato = conUnidades
    .map((l) => l.precio)
    .reduce((menor, precio) => (precio.centavos < menor.centavos ? precio : menor));
  return masBarato.porcentaje(unidades === 1 ? PORCENTAJE_UNA_UNIDAD : PORCENTAJE_VARIAS_UNIDADES);
}

/** Texto corto del premio según las unidades del pedido. */
export function textoPremio(lineas: readonly UnidadesConPrecio[]): string {
  const unidades = lineas.reduce((suma, l) => suma + Math.max(0, l.cantidad), 0);
  return unidades === 1
    ? `${PORCENTAJE_UNA_UNIDAD} % de descuento en tu producto`
    : `${PORCENTAJE_VARIAS_UNIDADES} % de descuento en una unidad del producto más económico`;
}
