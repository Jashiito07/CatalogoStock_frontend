/**
 * Revista interactiva (D-119, parte C): el catálogo de cada campaña se ve página por página como
 * imagen, sin abrir el PDF. El servidor dibuja las páginas al publicar el catálogo, así que cada
 * campaña nueva tiene su revista sin trabajo extra del Vendedor.
 * TypeScript puro (RNF-14).
 */

export type EstadoPaginas = 'PENDIENTE' | 'PROCESANDO' | 'LISTA' | 'FALLIDA';

export type TamanioPagina = 'grande' | 'miniatura';

/** Estado de las páginas de un catálogo, tal como viene en `GET /catalogos`. */
export interface InfoPaginas {
  readonly estado: EstadoPaginas;
  /** Solo cuando `estado` es `LISTA`. */
  readonly total: number | null;
  /** Ruta del índice de páginas (`/api/v1/catalogos/<id>/paginas`). */
  readonly url: string;
}

/** Una página del índice `GET /catalogos/{id}/paginas`. */
export interface PaginaRevista {
  readonly numero: number;
  readonly url: string;
  readonly urlMiniatura: string;
}

export interface IndicePaginas {
  readonly estado: EstadoPaginas;
  readonly total: number | null;
  readonly paginas: readonly PaginaRevista[];
}

const ESTADOS: readonly EstadoPaginas[] = ['PENDIENTE', 'PROCESANDO', 'LISTA', 'FALLIDA'];

function esEstadoPaginas(valor: unknown): valor is EstadoPaginas {
  return ESTADOS.includes(valor as EstadoPaginas);
}

function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

/** Comprueba `paginas` dentro de un catálogo de la API. */
export function esInfoPaginas(valor: unknown): valor is InfoPaginas {
  if (typeof valor !== 'object' || valor === null) return false;
  const p = valor as Record<string, unknown>;
  return (
    esEstadoPaginas(p['estado']) &&
    (p['total'] === null || esEnteroPositivo(p['total'])) &&
    esTexto(p['url'])
  );
}

function esPaginaRevista(valor: unknown): valor is PaginaRevista {
  if (typeof valor !== 'object' || valor === null) return false;
  const p = valor as Record<string, unknown>;
  return esEnteroPositivo(p['numero']) && esTexto(p['url']) && esTexto(p['urlMiniatura']);
}

/** Comprueba la respuesta de `GET /catalogos/{id}/paginas`. */
export function esIndicePaginas(valor: unknown): valor is IndicePaginas {
  if (typeof valor !== 'object' || valor === null) return false;
  const i = valor as Record<string, unknown>;
  return (
    esEstadoPaginas(i['estado']) &&
    (i['total'] === null || esEnteroPositivo(i['total'])) &&
    Array.isArray(i['paginas']) &&
    i['paginas'].every(esPaginaRevista)
  );
}

/** Cuántas páginas tiene la revista lista para ver; `null` si todavía no se puede ver. */
export function totalRevista(paginas: InfoPaginas | null | undefined): number | null {
  if (!paginas || paginas.estado !== 'LISTA' || paginas.total === null) return null;
  return paginas.total;
}

/** Lleva cualquier número a una página que exista (de 1 al total). */
export function limitarPagina(numero: number, total: number): number {
  if (!Number.isFinite(numero) || total < 1) return 1;
  return Math.min(Math.max(Math.trunc(numero), 1), total);
}

/**
 * Páginas que se ven juntas. En el celular, una sola. En pantallas anchas, como una revista
 * abierta: la portada sola y después de dos en dos (2-3, 4-5…); la última puede quedar sola.
 */
export function pliego(numero: number, total: number, doble: boolean): readonly number[] {
  const pagina = limitarPagina(numero, total);
  if (!doble || pagina === 1) return [pagina];
  const izquierda = pagina % 2 === 0 ? pagina : pagina - 1;
  return izquierda + 1 <= total ? [izquierda, izquierda + 1] : [izquierda];
}

/** Primera página del pliego siguiente, o `null` si ya es el último. */
export function paginaSiguiente(numero: number, total: number, doble: boolean): number | null {
  const actual = pliego(numero, total, doble);
  const siguiente = (actual.at(-1) ?? numero) + 1;
  return siguiente <= total ? siguiente : null;
}

/** Primera página del pliego anterior, o `null` si ya es el primero. */
export function paginaAnterior(numero: number, total: number, doble: boolean): number | null {
  const actual = pliego(numero, total, doble);
  const anterior = actual[0] - 1;
  return anterior >= 1 ? pliego(anterior, total, doble)[0] : null;
}

/** Contador para mostrar: «6 / 148» o «6-7 / 148». */
export function textoContador(paginas: readonly number[], total: number): string {
  const desde = paginas[0];
  const hasta = paginas.at(-1) ?? desde;
  return `${desde === hasta ? desde : `${desde}-${hasta}`} / ${total}`;
}

/**
 * Encabezado de la revista: «Catálogos de CARINA QUINTERO», con el nombre comercial que el
 * Vendedor guarda en «Mi negocio». Sin nombre, solo «Catálogos».
 */
export function tituloRevista(nombreComercial: string | null): string {
  const nombre = nombreComercial?.trim() ?? '';
  return nombre.length > 0 ? `Catálogos de ${nombre.toLocaleUpperCase('es')}` : 'Catálogos';
}

/** Niveles de zoom de los botones; el pellizco puede quedar en cualquier punto entre ellos. */
export const ZOOM_MINIMO = 1;
export const ZOOM_MAXIMO = 4;

export function limitarZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return ZOOM_MINIMO;
  return Math.min(Math.max(zoom, ZOOM_MINIMO), ZOOM_MAXIMO);
}
