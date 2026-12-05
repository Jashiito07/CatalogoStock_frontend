import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { Marca } from '../../dominio/marca';
import { normalizarCodigo, Producto } from '../../dominio/producto';
import { CatalogoLocal, FotosLocales } from '../puertos/catalogo-local.puerto';
import { conFuentesDeFotos } from './fuentes-fotos';

/**
 * D-90: el Cliente escribe el código que ve en el catálogo impreso o PDF de una marca y la
 * app le muestra ese producto. Busca en el catálogo descargado (F4), así que funciona sin
 * conexión. Solo encuentra lo que el Cliente puede ver: productos Disponibles (D-65).
 */
export class BuscarPorCodigo {
  constructor(
    private readonly catalogo: CatalogoLocal,
    private readonly fotos: FotosLocales,
    private readonly conectividad: Conectividad,
  ) {}

  /** Marcas del catálogo descargado, para elegir dónde buscar. */
  marcas(): Promise<readonly Marca[]> {
    return this.catalogo.listarMarcas();
  }

  /** El producto con ese código en esa marca, o `null`. Un código vacío no busca. */
  async ejecutar(marcaId: string, codigo: string): Promise<Producto | null> {
    if (marcaId === '' || normalizarCodigo(codigo) === '') return null;
    const producto = await this.catalogo.buscarPorCodigo(marcaId, codigo);
    if (producto === null) return null;
    const enLinea = await this.conectividad.estaConectado().catch(() => false);
    const [conFotos] = await conFuentesDeFotos([producto], this.fotos, enLinea);
    return conFotos ?? producto;
  }
}
