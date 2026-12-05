import { Dinero } from '../../compartido/dominio/dinero';
import { CopiaProducto, Linea, textoNoDisponible } from '../dominio/carrito';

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
