import { SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { GestionCarrito } from '../../carrito/aplicacion/gestion-carrito';
import { GestionEncargos } from '../../carrito/aplicacion/gestion-encargos';
import { claveDeEncargo } from '../../carrito/dominio/encargo';
import { CarritoParaPedidos } from '../aplicacion/puertos/pedidos.puertos';
import { LineaParaPedir, SolicitudPedido } from '../dominio/pedido';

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

  sentenciasQuitar(usuarioId: string, lineas: readonly LineaParaPedir[]): readonly SentenciaSql[] {
    return lineas.map((linea) =>
      linea.tipo === 'INMEDIATA'
        ? this.carrito.sentenciaQuitar(usuarioId, linea.productoId)
        : this.encargos.sentenciaQuitar(usuarioId, claveDeEncargo(linea.catalogoId, linea.codigos)),
    );
  }

  async devolver(usuarioId: string, lineas: SolicitudPedido['lineas']): Promise<readonly boolean[]> {
    const devueltas: boolean[] = [];
    for (const linea of lineas) {
      devueltas.push(
        linea.tipo === 'INMEDIATA'
          ? await this.carrito.asegurar(usuarioId, linea.productoId, linea.cantidad)
          : await this.encargos.asegurar(usuarioId, linea.catalogoId, linea.codigos, linea.cantidad),
      );
    }
    return devueltas;
  }
}
