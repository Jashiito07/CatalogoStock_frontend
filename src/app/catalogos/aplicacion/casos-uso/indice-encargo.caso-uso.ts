import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import {
  aCodigoEncargo,
  CodigoEncargo,
  formanDosPorUno,
  formanUnSet,
  normalizarCodigoEncargo,
  otraParteDe,
} from '../../dominio/codigo-encargo';
import { ApiCatalogos } from '../puertos/api-catalogos.puerto';
import { ClaveCodigo, IndiceEncargoLocal, MarcaConIndice } from '../puertos/indice-encargo.puerto';

/** Resultado de buscar un código en el índice del celular. */
export type BusquedaEncargo =
  | {
      readonly tipo: 'encontrado';
      readonly codigo: CodigoEncargo;
      /** D-111: las opciones de la otra parte si es un SET de combinación; si no, vacío. */
      readonly otraParte: readonly CodigoEncargo[];
    }
  | { readonly tipo: 'no-encontrado'; readonly codigo: string }
  | { readonly tipo: 'invalido' };

/** Resultado de buscar la otra parte de un SET de combinación. */
export type BusquedaOtraParte =
  | { readonly tipo: 'encontrado'; readonly codigo: CodigoEncargo }
  | { readonly tipo: 'no-es-del-set'; readonly codigo: string }
  | { readonly tipo: 'invalido' };

/**
 * Índice de códigos por encargo (F5b; D-91, D-103, D-111). Con conexión descarga el índice de
 * todos los catálogos vigentes y lo guarda en el celular; la búsqueda siempre es local, también
 * sin conexión (RNF-06). Si una descarga falla, se queda el índice anterior completo.
 */
export class IndiceEncargo {
  private enCurso: Promise<number | null> | null = null;

  constructor(
    private readonly api: ApiCatalogos,
    private readonly local: IndiceEncargoLocal,
    private readonly conectividad: Conectividad,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /**
   * Descarga los índices de los catálogos vigentes y reemplaza el guardado. Devuelve cuántos
   * códigos quedaron, o `null` si no hay conexión (se usa el índice guardado).
   */
  actualizar(): Promise<number | null> {
    this.enCurso ??= this.descargar().finally(() => {
      this.enCurso = null;
    });
    return this.enCurso;
  }

  /**
   * D-119: página de la revista donde está un código del catálogo (para saltar a ella desde la
   * búsqueda). `null` si el texto no es un código o no está en el índice guardado.
   */
  async paginaDeCodigo(catalogoId: string, texto: string): Promise<number | null> {
    const codigo = normalizarCodigoEncargo(texto);
    if (codigo === null) return null;
    const [encontrado] = await this.local.buscarClaves([{ catalogoId, codigo }]);
    return encontrado?.pagina ?? null;
  }

  /** D-119: los códigos de un catálogo guardados en el celular (sin conexión también). */
  delCatalogo(catalogoId: string): Promise<CodigoEncargo[]> {
    return this.local.delCatalogo(catalogoId);
  }

  /** F10: todos los códigos guardados (el chatbot los busca sin conexión). */
  todos(): Promise<CodigoEncargo[]> {
    return this.local.todos();
  }

  marcas(): Promise<MarcaConIndice[]> {
    return this.local.marcas();
  }

  actualizadoEn(): Promise<string | null> {
    return this.local.actualizadoEn();
  }

  async buscar(marcaId: string, texto: string): Promise<BusquedaEncargo> {
    const codigo = normalizarCodigoEncargo(texto);
    if (codigo === null) return { tipo: 'invalido' };
    const [encontrado] = await this.local.buscar(marcaId, codigo);
    if (encontrado === undefined) return { tipo: 'no-encontrado', codigo };
    // D-171: en una oferta 2x1, el segundo sale de los productos de la misma oferta.
    const otraParte =
      encontrado.combinacion === null
        ? encontrado.dosPorUno
          ? otraParteDe(encontrado, await this.local.delCatalogo(encontrado.catalogoId))
          : []
        : otraParteDe(encontrado, await this.local.delGrupo(encontrado.catalogoId, encontrado.combinacion.grupo));
    return { tipo: 'encontrado', codigo: encontrado, otraParte };
  }

  /** D-111, D-171: el segundo código debe ser de la otra parte del SET o de la misma oferta 2x1. */
  async buscarOtraParte(primero: CodigoEncargo, texto: string): Promise<BusquedaOtraParte> {
    const codigo = normalizarCodigoEncargo(texto);
    if (codigo === null) return { tipo: 'invalido' };
    const segundo = (await this.local.buscar(primero.marcaId, codigo)).find(
      (c) => formanUnSet(primero, c) || formanDosPorUno(primero, c),
    );
    return segundo === undefined ? { tipo: 'no-es-del-set', codigo } : { tipo: 'encontrado', codigo: segundo };
  }

  /** Los códigos que siguen en el índice (para el precio actual de los encargos del carrito). */
  vigentes(claves: readonly ClaveCodigo[]): Promise<CodigoEncargo[]> {
    return this.local.buscarClaves(claves);
  }

  private async descargar(): Promise<number | null> {
    if (!(await this.conectividad.estaConectado())) return null;
    const catalogos = (await this.api.listar()).filter((c) => c.estado === 'VIGENTE');
    const codigos: CodigoEncargo[] = [];
    for (const catalogo of catalogos) {
      const remotos = await this.api.listarCodigos(catalogo.id);
      const datos = {
        id: catalogo.id,
        nombre: catalogo.nombre,
        marcaId: catalogo.marca.id,
        marcaNombre: catalogo.marca.nombre,
      };
      codigos.push(...remotos.map((r) => aCodigoEncargo(r, datos)));
    }
    await this.local.reemplazar(codigos, this.ahora().toISOString());
    return codigos.length;
  }
}
