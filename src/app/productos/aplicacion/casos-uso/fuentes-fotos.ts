import { imagenPrincipal, Producto } from '../../dominio/producto';
import { FotosLocales } from '../puertos/catalogo-local.puerto';

/**
 * Completa en la foto principal de cada producto las fuentes para mostrar (D-80): la copia del
 * dispositivo si existe; si no, la del servidor. Sin conexión y sin la foto grande guardada, el
 * detalle usa la miniatura (se ve algo en lugar de una imagen rota).
 */
export async function conFuentesDeFotos(
  productos: readonly Producto[],
  fotos: FotosLocales,
  enLinea: boolean,
): Promise<readonly Producto[]> {
  const urls = productos.flatMap((p) => {
    const imagen = imagenPrincipal(p);
    return imagen ? [imagen.url, imagen.urlMiniatura ?? imagen.url] : [];
  });
  const locales = await fotos.resolver(urls).catch(() => new Map<string, string>());
  return productos.map((producto) => {
    const principal = imagenPrincipal(producto);
    if (principal === null) return producto;
    const remotaMiniatura = principal.urlMiniatura ?? principal.url;
    const srcMiniatura = locales.get(remotaMiniatura) ?? remotaMiniatura;
    const detalleLocal = locales.get(principal.url);
    const srcDetalle = detalleLocal ?? (enLinea ? principal.url : srcMiniatura);
    return {
      ...producto,
      imagenes: producto.imagenes.map((imagen) =>
        imagen.id === principal.id ? { ...imagen, srcMiniatura, srcDetalle } : imagen,
      ),
    };
  });
}
