import { GestionCarrito } from '../../carrito/aplicacion/gestion-carrito';
import { GestionEncargos } from '../../carrito/aplicacion/gestion-encargos';
import { claveDeEncargo } from '../../carrito/dominio/encargo';
import { CarritoParaPedidos } from '../aplicacion/puertos/pedidos.puertos';
import { LineaParaPedir } from '../dominio/pedido';

/**
 * El carrito visto desde pedidos (D-95): las líneas disponibles de «Entrega inmediata» y de «Por
 * encargo», con su precio actual. Las no disponibles se quedan en el carrito (D-88).
 */
export class CarritoParaPedidosLocal implements CarritoParaPedidos {
  constructor(
    private readonly carrito: GestionCarrito,
    private readonly encargos: GestionEncargos,
  ) {}

  async lineasParaPedir(usuarioId: string): Promise<LineaParaPedir[]> {
    const { lineas } = await this.carrito.cargarCarrito(usuarioId);
    const encargos = await this.encargos.cargar(usuarioId);
    return [
      ...lineas
        .filter((l) => l.disponible)
        .map(
          (l): LineaParaPedir => ({
            tipo: 'INMEDIATA',
            productoId: l.item.productoId,
            nombre: l.item.nombre,
            cantidad: l.item.cantidad,
            precio: l.precioActual,
          }),
        ),
      ...encargos
        .filter((l) => l.disponible)
        .map(
          (l): LineaParaPedir => ({
            tipo: 'ENCARGO',
            catalogoId: l.item.catalogoId,
            codigos: [...l.item.codigos],
            nombre: l.item.nombre,
            cantidad: l.item.cantidad,
            precio: l.precioActual,
            dosPorUno: l.item.dosPorUno,
            regalo: l.regalo ?? null,
          }),
        ),
    ];
  }

  async quitarPedidas(usuarioId: string, lineas: readonly LineaParaPedir[]): Promise<void> {
    for (const linea of lineas) {
      if (linea.tipo === 'INMEDIATA') {
        await this.carrito.eliminar(usuarioId, linea.productoId);
      } else {
        await this.encargos.eliminar(usuarioId, claveDeEncargo(linea.catalogoId, linea.codigos));
      }
    }
  }
}
