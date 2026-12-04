import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import {
  ConsultaProductos,
  FiltroProductos,
  normalizarBusqueda,
  PaginaProductos,
  TAMANIO_PAGINA,
} from '../../dominio/consulta';
import { CatalogoLocal, FotosLocales } from '../puertos/catalogo-local.puerto';
import { conFuentesDeFotos } from './fuentes-fotos';
import { SincronizarCatalogo } from './sincronizar-catalogo.caso-uso';

/**
 * Pide una página del catálogo guardado en el dispositivo (F4: RF-CAT-01 a RF-CAT-03, CA-10,
 * CA-11). Funciona sin conexión. La primera vez, si aún no hay nada guardado, descarga el
 * catálogo (requiere conexión: sin ella lanza `ErrorSinConexion`). Los precios, la
 * disponibilidad y el orden son los del servidor en la última descarga (RN-07).
 */
export class ConsultarProductos {
  constructor(
    private readonly catalogo: CatalogoLocal,
    private readonly fotos: FotosLocales,
    private readonly sincronizar: SincronizarCatalogo,
    private readonly conectividad: Conectividad,
  ) {}

  async ejecutar(filtro: FiltroProductos, pagina = 1): Promise<PaginaProductos> {
    const enLinea = await this.conectividad.estaConectado();
    if ((await this.catalogo.actualizadoEn()) === null) {
      if (!enLinea) throw new ErrorSinConexion();
      await this.sincronizar.ejecutar();
    }
    const consulta: ConsultaProductos = {
      ...filtro,
      busqueda: normalizarBusqueda(filtro.busqueda),
      pagina,
      tamanio: TAMANIO_PAGINA,
    };
    const resultado = await this.catalogo.buscar(consulta);
    return { ...resultado, elementos: await conFuentesDeFotos(resultado.elementos, this.fotos, enLinea) };
  }
}
