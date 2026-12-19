/**
 * Catálogos en PDF de cada campaña (P-033, D-65, docs/contrato-api/catalogos.md).
 * El PDF no se analiza: la app solo lo descarga y lo abre con el visor del teléfono.
 * TypeScript puro (RNF-14).
 */

import { esInfoPaginas, InfoPaginas, totalRevista } from './revista';

export type EstadoCatalogo = 'VIGENTE' | 'ARCHIVADO';

/** Lo que se muestra de la marca de un catálogo (también sin conexión). */
export interface MarcaDeCatalogo {
  readonly nombre: string;
  /** Color principal `#RRGGBB`. */
  readonly color: string;
  /** Texto con contraste ≥ 4.5:1 sobre `color` (lo calcula el servidor, RNF-11). */
  readonly textoSobreColor: string;
}

/** Catálogo tal como lo devuelve `GET /catalogos`. */
export interface Catalogo {
  readonly id: string;
  readonly nombre: string;
  readonly marca: MarcaDeCatalogo & { readonly id: string };
  readonly tamanioBytes: number;
  readonly estado: EstadoCatalogo;
  /** Ruta del PDF (`/api/v1/catalogos/<id>/archivo`). */
  readonly urlArchivo: string;
  readonly creadoEn: string;
  /** D-119: páginas como imágenes para la revista; `null` si el servidor no las informa. */
  readonly paginas: InfoPaginas | null;
}

/** Ficha guardada en SQLite de un catálogo ya descargado en el teléfono. */
export interface CatalogoDescargado {
  readonly id: string;
  readonly nombre: string;
  readonly marca: MarcaDeCatalogo;
  readonly tamanioBytes: number;
  readonly creadoEn: string;
  /**
   * Ruta dentro del almacenamiento privado de la app: el PDF (`catalogos/<id>.pdf`) o, si se
   * guardó la revista, la carpeta de sus páginas (`catalogos/revistas/<id>`).
   */
  readonly rutaLocal: string;
  readonly descargadoEn: string;
  /** D-119, parte E: páginas de la revista guardadas en el celular; `null` si es solo el PDF. */
  readonly paginas: number | null;
}

/** Un catálogo de la lista que ve el Cliente: del servidor, del teléfono o de ambos. */
export interface ElementoCatalogo {
  readonly id: string;
  readonly nombre: string;
  readonly marca: MarcaDeCatalogo;
  readonly tamanioBytes: number;
  readonly creadoEn: string;
  /** Ruta del PDF en el servidor; `null` si la lista salió solo del teléfono (sin conexión). */
  readonly urlArchivo: string | null;
  /** Ruta del PDF (o de la carpeta de la revista) en el teléfono; `null` si no se descargó. */
  readonly rutaLocal: string | null;
  /** D-119: páginas de la revista lista para ver; `null` si aún no se dibujó o sin conexión. */
  readonly totalPaginas: number | null;
  /** D-119, parte E: la revista está guardada en el celular (se ve sin conexión). */
  readonly revistaGuardada: boolean;
}

/** Identificador seguro para formar la ruta del archivo local (`catalogos/<id>.pdf`). */
const PATRON_ID = /^[A-Za-z0-9-]{1,64}$/;

const PATRON_COLOR = /^#[0-9A-Fa-f]{6}$/;

function esColor(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_COLOR.test(valor);
}

export function esIdCatalogo(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_ID.test(valor);
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function esMarcaDeCatalogo(valor: unknown): valor is Catalogo['marca'] {
  if (typeof valor !== 'object' || valor === null) return false;
  const m = valor as Record<string, unknown>;
  return (
    esTexto(m['id']) &&
    esTexto(m['nombre']) &&
    esColor(m['color']) &&
    esColor(m['textoSobreColor'])
  );
}

/** Comprueba la forma de un catálogo de la respuesta de la API. */
export function esCatalogo(valor: unknown): valor is Catalogo {
  if (typeof valor !== 'object' || valor === null) return false;
  const c = valor as Record<string, unknown>;
  return (
    esIdCatalogo(c['id']) &&
    esTexto(c['nombre']) &&
    esMarcaDeCatalogo(c['marca']) &&
    typeof c['tamanioBytes'] === 'number' &&
    Number.isSafeInteger(c['tamanioBytes']) &&
    c['tamanioBytes'] > 0 &&
    (c['estado'] === 'VIGENTE' || c['estado'] === 'ARCHIVADO') &&
    esTexto(c['urlArchivo']) &&
    esTexto(c['creadoEn']) &&
    // D-119: `paginas` es opcional para tolerar un servidor anterior; si viene, debe ser válido.
    (c['paginas'] === undefined || c['paginas'] === null || esInfoPaginas(c['paginas']))
  );
}

function marcaVisible(marca: MarcaDeCatalogo): MarcaDeCatalogo {
  return { nombre: marca.nombre, color: marca.color, textoSobreColor: marca.textoSobreColor };
}

/**
 * Lista en línea: los catálogos vigentes del servidor, en su orden, marcando cuáles ya
 * están en el teléfono. Los datos que se muestran son siempre los del servidor.
 */
export function combinarCatalogos(
  remotos: readonly Catalogo[],
  descargados: readonly CatalogoDescargado[],
): ElementoCatalogo[] {
  const porId = new Map(descargados.map((d) => [d.id, d]));
  return remotos
    .filter((c) => c.estado === 'VIGENTE')
    .map((c) => {
      const local = porId.get(c.id);
      const paginasGuardadas = local?.paginas ?? null;
      return {
        id: c.id,
        nombre: c.nombre,
        marca: marcaVisible(c.marca),
        tamanioBytes: c.tamanioBytes,
        creadoEn: c.creadoEn,
        urlArchivo: c.urlArchivo,
        rutaLocal: local?.rutaLocal ?? null,
        // Una revista guardada se puede ver aunque el servidor la esté redibujando.
        totalPaginas: totalRevista(c.paginas) ?? paginasGuardadas,
        revistaGuardada: paginasGuardadas !== null,
      };
    });
}

/** Lista sin conexión: solo los catálogos guardados en el teléfono. */
export function elementosDescargados(descargados: readonly CatalogoDescargado[]): ElementoCatalogo[] {
  return descargados.map((d) => ({
    id: d.id,
    nombre: d.nombre,
    marca: marcaVisible(d.marca),
    tamanioBytes: d.tamanioBytes,
    creadoEn: d.creadoEn,
    urlArchivo: null,
    rutaLocal: d.rutaLocal,
    // D-119, parte E: sin conexión solo se ve la revista si sus páginas están en el celular.
    totalPaginas: d.paginas,
    revistaGuardada: d.paginas !== null,
  }));
}

/**
 * Descargados que el servidor ya no publica (archivados o eliminados por el Vendedor):
 * la app borra su archivo y su ficha (contrato, «Archivados»).
 */
export function catalogosRetirados(
  remotos: readonly Catalogo[],
  descargados: readonly CatalogoDescargado[],
): CatalogoDescargado[] {
  const vigentes = new Set(remotos.filter((c) => c.estado === 'VIGENTE').map((c) => c.id));
  return descargados.filter((d) => !vigentes.has(d.id));
}

const BYTES_POR_MB = 1024 * 1024;

/**
 * Peso aproximado de una página guardada (grande + miniatura en WebP). Medido con el C12 de
 * Yanbal: 148 páginas ≈ 25 MB. El servidor no informa el peso de las imágenes.
 */
export const BYTES_POR_PAGINA_REVISTA = 180 * 1024;

/** Peso aproximado de la revista guardada en el celular. */
export function tamanioRevistaBytes(totalPaginas: number): number {
  return Math.max(0, Math.trunc(totalPaginas)) * BYTES_POR_PAGINA_REVISTA;
}

/** Tamaño para mostrar, con un decimal: «12.4 MB». Nunca muestra «0.0 MB». */
export function tamanioEnMb(bytes: number): string {
  const mb = Math.max(bytes / BYTES_POR_MB, 0.1);
  return `${mb.toFixed(1)} MB`;
}
