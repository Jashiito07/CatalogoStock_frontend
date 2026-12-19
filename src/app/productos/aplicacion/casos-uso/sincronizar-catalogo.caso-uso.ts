import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import {
  fotosPrincipales,
  PAGINAS_MAXIMAS_DESCARGA,
  TAMANIO_DESCARGA,
} from '../../dominio/catalogo-local';
import { SIN_FILTROS } from '../../dominio/consulta';
import { Producto } from '../../dominio/producto';
import { ApiProductos } from '../puertos/api-productos.puerto';
import { CatalogoLocal, FotosLocales } from '../puertos/catalogo-local.puerto';

/** Resultado de una descarga del catálogo. */
export interface ResultadoSincronizacion {
  readonly productos: number;
  readonly actualizadoEn: string;
  /** Miniaturas que no se pudieron guardar (se reintentan en la próxima descarga). */
  readonly fotosFallidas: number;
}

/** Fotos simultáneas al descargar: rápido sin saturar la red del celular. */
const DESCARGAS_SIMULTANEAS = 4;

/** Descarga las URLs con unas pocas a la vez; devuelve cuántas fallaron. */
async function descargarTodas(
  urls: readonly string[],
  guardar: (url: string) => Promise<void>,
  alAvanzar?: (hechas: number, total: number) => void,
): Promise<number> {
  let siguiente = 0;
  let hechas = 0;
  let fallidas = 0;
  const trabajador = async (): Promise<void> => {
    while (siguiente < urls.length) {
      const url = urls[siguiente++] as string;
      try {
        await guardar(url);
      } catch {
        fallidas++;
      }
      hechas++;
      alAvanzar?.(hechas, urls.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(DESCARGAS_SIMULTANEAS, urls.length) }, trabajador));
  return fallidas;
}

/**
 * Descarga el catálogo completo y lo guarda en el dispositivo (F4: RF-SIN-05, RF-SIN-01;
 * D-79, D-80). Pide las marcas y todas las páginas de productos, reemplaza lo guardado en una
 * transacción y guarda las miniaturas de las fotos principales; borra las fotos que ya no se
 * usan. El servidor decide qué ve el Cliente (solo Disponibles, D-65) y sus precios (RN-11):
 * la app no calcula nada. Si ya hay una descarga en curso, devuelve esa misma.
 */
export class SincronizarCatalogo {
  private enCurso: Promise<ResultadoSincronizacion> | null = null;

  constructor(
    private readonly api: ApiProductos,
    private readonly catalogo: CatalogoLocal,
    private readonly fotos: FotosLocales,
    private readonly conectividad: Conectividad,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  get descargando(): boolean {
    return this.enCurso !== null;
  }

  ejecutar(): Promise<ResultadoSincronizacion> {
    this.enCurso ??= this.descargar().finally(() => {
      this.enCurso = null;
    });
    return this.enCurso;
  }

  /** «Descargar todas las fotos» (D-80): las fotos grandes que aún no están guardadas. */
  async descargarFotosGrandes(alAvanzar?: (hechas: number, total: number) => void): Promise<number> {
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    const pendientes = await this.fotosGrandesPendientes();
    return descargarTodas(pendientes, (url) => this.fotos.guardar(url), alAvanzar);
  }

  /** URLs de las fotos grandes que todavía no están en el dispositivo. */
  async fotosGrandesPendientes(): Promise<readonly string[]> {
    if (!this.fotos.guardaEnDispositivo) return [];
    const { detalles } = fotosPrincipales(await this.catalogo.listarTodos());
    const guardadas = await this.fotos.resolver(detalles);
    return detalles.filter((url) => !guardadas.has(url));
  }

  private async descargar(): Promise<ResultadoSincronizacion> {
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    const marcas = (await this.api.listarMarcas()).filter((m) => m.activa);
    const productos: Producto[] = [];
    for (let pagina = 1; pagina <= PAGINAS_MAXIMAS_DESCARGA; pagina++) {
      const respuesta = await this.api.listarProductos({
        ...SIN_FILTROS,
        pagina,
        tamanio: TAMANIO_DESCARGA,
      });
      productos.push(...respuesta.elementos);
      if (respuesta.elementos.length === 0 || productos.length >= respuesta.total) break;
    }
    const vistos = new Set<string>();
    const unicos = productos.filter((p) => !vistos.has(p.id) && vistos.add(p.id));
    const actualizadoEn = this.ahora().toISOString();
    await this.catalogo.reemplazar({ marcas, productos: unicos, actualizadoEn });

    let fotosFallidas = 0;
    if (this.fotos.guardaEnDispositivo) {
      const { miniaturas, detalles } = fotosPrincipales(unicos);
      // Primero se borran las que ya no se usan (productos agotados o eliminados).
      await this.fotos.conservarSolo([...miniaturas, ...detalles]).catch(() => undefined);
      fotosFallidas = await descargarTodas(miniaturas, (url) => this.fotos.guardar(url));
    }
    return { productos: unicos.length, actualizadoEn, fotosFallidas };
  }
}
