import { conFuentesDeFotos } from '../../productos/aplicacion/casos-uso/fuentes-fotos';
import { CatalogoLocal, FotosLocales } from '../../productos/aplicacion/puertos/catalogo-local.puerto';
import { imagenPrincipal } from '../../productos/dominio/producto';
import { CatalogoParaCarrito, ProductoParaCarrito } from '../aplicacion/puertos/carrito.puertos';

/**
 * El catálogo descargado (F4) visto desde el carrito: precio actual (D-86) y la miniatura, que
 * se usa del celular si está guardada (sin conexión, D-80).
 */
export class CatalogoParaCarritoLocal implements CatalogoParaCarrito {
  constructor(
    private readonly catalogo: CatalogoLocal,
    private readonly fotos: FotosLocales,
  ) {}

  async buscar(ids: readonly string[]): Promise<ReadonlyMap<string, ProductoParaCarrito>> {
    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return new Map();
    const productos = await conFuentesDeFotos(await this.catalogo.buscarPorIds(unicos), this.fotos, false);
    return new Map(
      productos.map((producto) => {
        const imagen = imagenPrincipal(producto);
        return [
          producto.id,
          {
            id: producto.id,
            precio: producto.precio,
            imagenUrl: imagen ? (imagen.srcMiniatura ?? imagen.urlMiniatura ?? imagen.url) : null,
            copia: {
              productoId: producto.id,
              nombre: producto.nombre,
              marcaId: producto.marca.id,
              marcaNombre: producto.marca.nombre,
            },
          },
        ];
      }),
    );
  }
}
