import { SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Conectividad } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import {
  CANTIDAD_MAXIMA,
  construirLineas,
  CopiaProducto,
  EstadoRemoto,
  idsSinCatalogo,
  ItemCarrito,
  ItemGuardado,
  limitarCantidad,
  Linea,
  resumir,
  ResumenCarrito,
} from '../dominio/carrito';
import {
  CatalogoParaCarrito,
  ConsultaDisponibilidad,
  ProductoParaCarrito,
  RepositorioCarrito,
} from './puertos/carrito.puertos';

/** El producto ya no está en el catálogo guardado: no se puede agregar ni cambiar (D-88). */
export class ErrorProductoNoDisponible extends Error {
  constructor() {
    super('Este producto no está disponible por ahora.');
    this.name = 'ErrorProductoNoDisponible';
  }
}

export interface EstadoCarrito {
  readonly lineas: readonly Linea<ItemCarrito>[];
  readonly resumen: ResumenCarrito;
}

export type ResultadoAgregar = 'agregado' | 'aumentado' | 'maximo';

/**
 * Casos de uso del carrito y de guardados (F5; contrato carrito.md). Todo funciona sin
 * conexión con SQLite (RNF-06); solo la consulta de los productos no disponibles usa la red,
 * y si falla se muestra «No disponible por ahora» sin fecha.
 */
export class GestionCarrito {
  constructor(
    private readonly repositorio: RepositorioCarrito,
    private readonly catalogo: CatalogoParaCarrito,
    private readonly disponibilidad: ConsultaDisponibilidad,
    private readonly conectividad: Conectividad,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  async cargarCarrito(usuarioId: string): Promise<EstadoCarrito> {
    const items = await this.repositorio.listarCarrito(usuarioId);
    const catalogo = await this.catalogo.buscar(items.map((i) => i.productoId));
    const lineas = construirLineas(items, catalogo, await this.estadosRemotos(items, catalogo));
    return { lineas, resumen: resumir(lineas) };
  }

  async cargarGuardados(usuarioId: string): Promise<Linea<ItemGuardado>[]> {
    const items = await this.repositorio.listarGuardados(usuarioId);
    const catalogo = await this.catalogo.buscar(items.map((i) => i.productoId));
    return construirLineas(items, catalogo, await this.estadosRemotos(items, catalogo));
  }

  /** RF-CAR-01: agrega una unidad (o suma una si ya estaba, sin pasar de 99, D-87). */
  async agregar(usuarioId: string, productoId: string): Promise<ResultadoAgregar> {
    const producto = await this.productoDisponible(productoId);
    const actual = (await this.repositorio.listarCarrito(usuarioId)).find(
      (i) => i.productoId === productoId,
    );
    if (actual && actual.cantidad >= CANTIDAD_MAXIMA) return 'maximo';
    const ahora = this.ahora();
    await this.repositorio.guardarEnCarrito(
      usuarioId,
      actual
        ? { ...actual, cantidad: actual.cantidad + 1 }
        : { ...copiaDe(producto), cantidad: 1, agregadoEn: ahora },
      ahora,
    );
    return actual ? 'aumentado' : 'agregado';
  }

  /** RF-CAR-02 / D-87: fija la cantidad entre 1 y 99. Solo productos disponibles. */
  async cambiarCantidad(usuarioId: string, productoId: string, cantidad: number): Promise<void> {
    const actual = (await this.repositorio.listarCarrito(usuarioId)).find(
      (i) => i.productoId === productoId,
    );
    if (!actual) return;
    await this.productoDisponible(productoId);
    await this.repositorio.guardarEnCarrito(
      usuarioId,
      { ...actual, cantidad: limitarCantidad(cantidad) },
      this.ahora(),
    );
  }

  /** RF-CAR-03 / CA-14 (la confirmación la pide la pantalla). */
  eliminar(usuarioId: string, productoId: string): Promise<void> {
    return this.repositorio.quitarDelCarrito(usuarioId, productoId);
  }

  /** APP-05: para quitarlo en la misma transacción que guarda el pedido. */
  sentenciaQuitar(usuarioId: string, productoId: string): SentenciaSql {
    return this.repositorio.sentenciaQuitarDelCarrito(usuarioId, productoId);
  }

  /**
   * APP-02: deja en el carrito al menos `cantidad` unidades (repetirlo no suma). `false` si el
   * producto ya no está disponible.
   */
  async asegurar(usuarioId: string, productoId: string, cantidad: number): Promise<boolean> {
    const producto = (await this.catalogo.buscar([productoId])).get(productoId);
    if (!producto) return false;
    const actual = (await this.repositorio.listarCarrito(usuarioId)).find((i) => i.productoId === productoId);
    const ahora = this.ahora();
    await this.repositorio.guardarEnCarrito(
      usuarioId,
      {
        ...(actual ?? { ...copiaDe(producto), agregadoEn: ahora }),
        cantidad: limitarCantidad(Math.max(actual?.cantidad ?? 0, cantidad)),
      },
      ahora,
    );
    return true;
  }

  /** RF-CAR-05 desde el detalle del producto. */
  async guardarParaDespues(usuarioId: string, productoId: string): Promise<void> {
    const producto = await this.productoDisponible(productoId);
    await this.repositorio.guardarParaDespues(usuarioId, {
      ...copiaDe(producto),
      guardadoEn: this.ahora(),
    });
  }

  /** RF-CAR-05 desde el carrito: lo saca del carrito y lo guarda (disponible o no). */
  async moverAGuardados(usuarioId: string, productoId: string): Promise<void> {
    const actual = (await this.repositorio.listarCarrito(usuarioId)).find(
      (i) => i.productoId === productoId,
    );
    if (!actual) return;
    const { productoId: id, nombre, marcaId, marcaNombre, precio } = actual;
    await this.repositorio.moverAGuardados(usuarioId, {
      productoId: id,
      nombre,
      marcaId,
      marcaNombre,
      precio,
      guardadoEn: this.ahora(),
    });
  }

  /** RF-CAR-06 / CA-15: vuelve al carrito con 1 unidad (o suma 1). Solo si está disponible. */
  async moverAlCarrito(usuarioId: string, productoId: string): Promise<void> {
    const producto = await this.productoDisponible(productoId);
    const actual = (await this.repositorio.listarCarrito(usuarioId)).find(
      (i) => i.productoId === productoId,
    );
    const ahora = this.ahora();
    await this.repositorio.moverAlCarrito(
      usuarioId,
      actual
        ? { ...actual, cantidad: limitarCantidad(actual.cantidad + 1) }
        : { ...copiaDe(producto), cantidad: 1, agregadoEn: ahora },
      ahora,
    );
  }

  quitarGuardado(usuarioId: string, productoId: string): Promise<void> {
    return this.repositorio.quitarGuardado(usuarioId, productoId);
  }

  /** D-89: al eliminar la cuenta se borra su carrito y sus guardados. */
  borrarDeCuenta(usuarioId: string): Promise<void> {
    return this.repositorio.borrarDeCuenta(usuarioId);
  }

  private async productoDisponible(productoId: string): Promise<ProductoParaCarrito> {
    const producto = (await this.catalogo.buscar([productoId])).get(productoId);
    if (!producto) throw new ErrorProductoNoDisponible();
    return producto;
  }

  private async estadosRemotos(
    items: readonly CopiaProducto[],
    catalogo: ReadonlyMap<string, ProductoParaCarrito>,
  ): Promise<ReadonlyMap<string, EstadoRemoto>> {
    const ids = idsSinCatalogo(items, catalogo);
    if (ids.length === 0) return new Map();
    try {
      if (!(await this.conectividad.estaConectado())) return new Map();
      return await this.disponibilidad.consultar(ids);
    } catch {
      // Sin la fecha se muestra «No disponible por ahora»: nunca se bloquea el carrito.
      return new Map();
    }
  }

  private ahora(): string {
    return this.reloj().toISOString();
  }
}

function copiaDe(producto: ProductoParaCarrito): CopiaProducto {
  return { ...producto.copia, precio: producto.precio };
}
