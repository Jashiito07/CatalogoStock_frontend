import { CodigoEncargo } from '../../catalogos/dominio/codigo-encargo';
import { CANTIDAD_MAXIMA, limitarCantidad } from '../dominio/carrito';
import {
  claveDeCodigo,
  construirLineasEncargo,
  crearEncargo,
  LineaEncargo,
} from '../dominio/encargo';
import { RepositorioCarrito } from './puertos/carrito.puertos';

/** El índice del celular, para el precio actual de los encargos (F5b). */
export interface IndiceParaEncargos {
  vigentes(claves: readonly { catalogoId: string; codigo: string }[]): Promise<readonly CodigoEncargo[]>;
}

export type ResultadoEncargo = 'agregado' | 'aumentado' | 'maximo';

/**
 * Encargos del carrito (F5b; D-91, D-94, D-95, D-111). Todo es local (SQLite): agregar por código
 * funciona sin conexión. El precio actual sale del índice descargado; el servidor lo vuelve a
 * verificar al crear el pedido (RN-07).
 */
export class GestionEncargos {
  constructor(
    private readonly repositorio: RepositorioCarrito,
    private readonly indice: IndiceParaEncargos,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  async cargar(usuarioId: string): Promise<LineaEncargo[]> {
    const items = await this.repositorio.listarEncargos(usuarioId);
    const claves = items.flatMap((i) => i.codigos.map((codigo) => ({ catalogoId: i.catalogoId, codigo })));
    const vigentes = await this.indice.vigentes(claves);
    const mapa = new Map(vigentes.map((c) => [claveDeCodigo(c.catalogoId, c.codigo), c]));
    return construirLineasEncargo(items, mapa);
  }

  /**
   * Agrega un código (o los dos de un SET de combinación, D-111). Si ya estaba, suma la cantidad,
   * sin pasar de 99 (D-87).
   */
  async agregar(
    usuarioId: string,
    codigo: CodigoEncargo,
    otraParte: CodigoEncargo | null = null,
    cantidad = 1,
  ): Promise<ResultadoEncargo> {
    const nuevo = crearEncargo(codigo, otraParte, this.ahora());
    const actual = (await this.repositorio.listarEncargos(usuarioId)).find((i) => i.clave === nuevo.clave);
    if (actual && actual.cantidad >= CANTIDAD_MAXIMA) return 'maximo';
    const sumar = limitarCantidad(cantidad);
    await this.repositorio.guardarEncargo(
      usuarioId,
      actual
        ? { ...actual, cantidad: limitarCantidad(actual.cantidad + sumar) }
        : { ...nuevo, cantidad: sumar },
      this.ahora(),
    );
    return actual ? 'aumentado' : 'agregado';
  }

  /** D-87: de 1 a 99. */
  async cambiarCantidad(usuarioId: string, clave: string, cantidad: number): Promise<void> {
    const actual = (await this.repositorio.listarEncargos(usuarioId)).find((i) => i.clave === clave);
    if (!actual) return;
    await this.repositorio.guardarEncargo(usuarioId, { ...actual, cantidad: limitarCantidad(cantidad) }, this.ahora());
  }

  /** CA-14 (la confirmación la pide la pantalla). */
  eliminar(usuarioId: string, clave: string): Promise<void> {
    return this.repositorio.quitarEncargo(usuarioId, clave);
  }

  private ahora(): string {
    return this.reloj().toISOString();
  }
}
