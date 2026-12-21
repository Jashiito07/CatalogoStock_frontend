import { esParDosPorUno, partesDelSet } from '../../catalogos/dominio/codigo-encargo';
import { Dinero } from '../../compartido/dominio/dinero';
import { CopiaProducto, Linea, textoNoDisponible } from '../dominio/carrito';
import { LineaEncargo } from '../dominio/encargo';

/** Datos listos para mostrar un producto del carrito o de guardados (solo presentación). */
export interface VistaLinea {
  readonly id: string;
  readonly nombre: string;
  readonly marca: string;
  readonly imagenUrl: string | null;
  readonly disponible: boolean;
  readonly cantidad: number;
  readonly precio: string;
  readonly total: string;
  /** D-86: «El precio cambió (antes $X)»; `null` si no cambió. */
  readonly cambioDePrecio: string | null;
  /** D-88: aviso con la fecha de reposición si la hay (CA-09); `null` si está disponible. */
  readonly noDisponible: string | null;
}

export function enDolares(monto: Dinero): string {
  return `$${monto.aTexto()}`;
}

export function aVistaLinea(linea: Linea<CopiaProducto>): VistaLinea {
  const cantidad = 'cantidad' in linea.item ? Number(linea.item.cantidad) : 1;
  return {
    id: linea.item.productoId,
    nombre: linea.item.nombre,
    marca: linea.item.marcaNombre,
    imagenUrl: linea.imagenUrl,
    disponible: linea.disponible,
    cantidad,
    precio: enDolares(linea.precioActual),
    total: enDolares(linea.total),
    cambioDePrecio:
      linea.precioAnterior === null ? null : `El precio cambió (antes ${enDolares(linea.precioAnterior)})`,
    noDisponible: linea.disponible ? null : textoNoDisponible(linea.remoto),
  };
}

/** Datos listos para mostrar un encargo de la sección «Por encargo» (F5b, D-95). */
export interface VistaEncargo {
  /** Clave del encargo (`<catálogo>:<código>`). */
  readonly id: string;
  readonly nombre: string;
  /** Lo que va como título: el nombre, «Set» u «Oferta 2x1» (sus productos van en `partes`). */
  readonly titulo: string;
  /** D-103 / D-111: lo que incluye un set; vacío si es un producto suelto. */
  readonly partes: readonly string[];
  readonly marca: string;
  /** «Código 2037» o «Códigos 4683 + 5104». */
  readonly codigos: string;
  readonly disponible: boolean;
  readonly cantidad: number;
  readonly precio: string;
  /** D-93: precio normal tachado; `null` si no hay oferta. */
  readonly precioNormal: string | null;
  readonly total: string;
  readonly dosPorUno: boolean;
  readonly cambioDePrecio: string | null;
  readonly noDisponible: string | null;
}

export function aVistaEncargo(linea: LineaEncargo): VistaEncargo {
  const { item } = linea;
  return {
    id: item.clave,
    nombre: item.nombre,
    titulo: esParDosPorUno(item.nombre) ? 'Oferta 2x1' : partesDelSet(item.nombre).length > 0 ? 'Set' : item.nombre,
    partes: partesDelSet(item.nombre),
    marca: item.marcaNombre,
    codigos: item.codigos.length === 1 ? `Código ${item.codigos[0]}` : `Códigos ${item.codigos.join(' + ')}`,
    disponible: linea.disponible,
    cantidad: item.cantidad,
    precio: enDolares(linea.precioActual),
    precioNormal: linea.precioNormalActual === null ? null : enDolares(linea.precioNormalActual),
    total: enDolares(linea.total),
    dosPorUno: item.dosPorUno,
    cambioDePrecio:
      linea.precioAnterior === null ? null : `El precio cambió (antes ${enDolares(linea.precioAnterior)})`,
    noDisponible: linea.disponible
      ? null
      : 'Este código ya no está en el catálogo vigente de la marca. Pregunta a tu vendedor.',
  };
}
