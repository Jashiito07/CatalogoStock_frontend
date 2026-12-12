import {
  Conectividad,
  TipoConexion,
} from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import {
  Catalogo,
  catalogosRetirados,
  CatalogoDescargado,
  combinarCatalogos,
  ElementoCatalogo,
  elementosDescargados,
} from '../../dominio/catalogo';
import { TamanioPagina } from '../../dominio/revista';
import { ApiCatalogos } from '../puertos/api-catalogos.puerto';
import { ArchivosCatalogo, OyenteProgreso } from '../puertos/archivos-catalogo.puerto';
import { RepositorioCatalogosDescargados } from '../puertos/repositorio-catalogos.puerto';

/** Por qué la lista salió solo del teléfono. */
export type FalloLista = 'sinConexion' | 'error';

export interface ListaCatalogos {
  readonly elementos: readonly ElementoCatalogo[];
  /** `servidor`: lista oficial en línea; `dispositivo`: solo los descargados (sin conexión). */
  readonly origen: 'servidor' | 'dispositivo';
  readonly fallo: FalloLista | null;
}

/**
 * Casos de uso de los catálogos PDF (P-033, D-65):
 *
 * - `listar`: en línea, los vigentes del servidor marcando los descargados; borra del teléfono
 *   los que el servidor ya no publica. Sin conexión (o si el servidor falla), solo los
 *   descargados de SQLite.
 * - `descargar`: requiere conexión (RNF-06); guarda el archivo y luego su ficha. En el teléfono,
 *   si la revista está lista, guarda sus páginas en lugar del PDF (D-119, parte E).
 * - `abrir`, `quitar` y ver la revista guardada: funcionan sin conexión.
 */
export class GestionCatalogos {
  constructor(
    private readonly api: ApiCatalogos,
    private readonly repositorio: RepositorioCatalogosDescargados,
    private readonly archivos: ArchivosCatalogo,
    private readonly conectividad: Conectividad,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  get guardaEnDispositivo(): boolean {
    return this.archivos.guardaEnDispositivo;
  }

  tipoConexion(): Promise<TipoConexion> {
    return this.conectividad.tipoConexion();
  }

  async listar(): Promise<ListaCatalogos> {
    const descargados = await this.leerDescargados();
    if (!(await this.conectividad.estaConectado())) {
      return this.soloDescargados(descargados, 'sinConexion');
    }
    let remotos: readonly Catalogo[];
    try {
      remotos = await this.api.listar();
    } catch (error) {
      return this.soloDescargados(
        descargados,
        error instanceof ErrorSinConexion ? 'sinConexion' : 'error',
      );
    }
    const retirados = catalogosRetirados(remotos, descargados);
    await Promise.all(retirados.map((r) => this.borrarDescargado(r.id, r.rutaLocal)));
    return { elementos: combinarCatalogos(remotos, descargados), origen: 'servidor', fallo: null };
  }

  /**
   * Descarga el PDF. En el teléfono lo guarda y devuelve el elemento con su ruta local; en
   * el navegador lo abre en una pestaña nueva y devuelve el elemento sin cambios.
   */
  async descargar(
    elemento: ElementoCatalogo,
    alProgresar: OyenteProgreso,
  ): Promise<ElementoCatalogo> {
    if (elemento.urlArchivo === null || !(await this.conectividad.estaConectado())) {
      throw new ErrorSinConexion();
    }
    if (!this.archivos.guardaEnDispositivo) {
      await this.archivos.abrirEnLinea(elemento.urlArchivo, alProgresar);
      return elemento;
    }
    const revista = elemento.totalPaginas !== null ? await this.paginasListas(elemento.id) : null;
    const rutaLocal = revista
      ? await this.archivos.descargarRevista(elemento.id, revista, alProgresar)
      : await this.archivos.descargar(elemento.id, elemento.urlArchivo, alProgresar);
    const paginas = revista ? revista.length : null;
    const ficha: CatalogoDescargado = {
      id: elemento.id,
      nombre: elemento.nombre,
      marca: elemento.marca,
      tamanioBytes: elemento.tamanioBytes,
      creadoEn: elemento.creadoEn,
      rutaLocal,
      descargadoEn: this.ahora().toISOString(),
      paginas,
    };
    try {
      await this.repositorio.guardar(ficha);
    } catch (error) {
      // Sin ficha no se podría listar ni quitar: no se deja un archivo huérfano.
      await this.archivos.borrar(rutaLocal).catch(() => undefined);
      throw error;
    }
    return {
      ...elemento,
      rutaLocal,
      revistaGuardada: paginas !== null,
      totalPaginas: paginas ?? elemento.totalPaginas,
    };
  }

  /** D-119, parte E: la ficha de la revista guardada en el celular, o `null` si no lo está. */
  async revistaGuardada(catalogoId: string): Promise<CatalogoDescargado | null> {
    const ficha = (await this.leerDescargados()).find((d) => d.id === catalogoId);
    return ficha && ficha.paginas !== null ? ficha : null;
  }

  /** Dirección local de una página de la revista guardada (para `<img>`, sin conexión). */
  urlPaginaGuardada(ficha: CatalogoDescargado, numero: number, tamanio: TamanioPagina): Promise<string> {
    return this.archivos.urlPaginaGuardada(ficha.rutaLocal, numero, tamanio);
  }

  async abrir(elemento: ElementoCatalogo): Promise<void> {
    if (elemento.rutaLocal === null || elemento.revistaGuardada) {
      throw new Error('El PDF del catálogo no está descargado.');
    }
    await this.archivos.abrir(elemento.rutaLocal);
  }

  /** «Quitar del celular»: borra el archivo y la ficha. */
  async quitar(elemento: ElementoCatalogo): Promise<ElementoCatalogo> {
    if (elemento.rutaLocal !== null) await this.archivos.borrar(elemento.rutaLocal);
    await this.repositorio.borrar(elemento.id);
    return { ...elemento, rutaLocal: null, revistaGuardada: false };
  }

  /**
   * Páginas de la revista si el servidor las tiene listas; si no (se está redibujando o falló),
   * `null` y se guarda el PDF como antes.
   */
  private async paginasListas(catalogoId: string) {
    const indice = await this.api.listarPaginas(catalogoId);
    return indice.estado === 'LISTA' && indice.paginas.length > 0
      ? [...indice.paginas].sort((a, b) => a.numero - b.numero)
      : null;
  }

  private async leerDescargados(): Promise<CatalogoDescargado[]> {
    try {
      return await this.repositorio.listar();
    } catch {
      // Sin base local (por ejemplo, almacenamiento lleno) se sigue con la lista del servidor.
      return [];
    }
  }

  private soloDescargados(
    descargados: readonly CatalogoDescargado[],
    fallo: FalloLista,
  ): ListaCatalogos {
    return { elementos: elementosDescargados(descargados), origen: 'dispositivo', fallo };
  }

  /** La limpieza nunca impide mostrar la lista: si algo falla, se intenta la próxima vez. */
  private async borrarDescargado(id: string, rutaLocal: string): Promise<void> {
    try {
      await this.archivos.borrar(rutaLocal);
      await this.repositorio.borrar(id);
    } catch {
      // Se reintenta en la siguiente carga en línea.
    }
  }
}
