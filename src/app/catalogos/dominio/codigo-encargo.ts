import { Dinero } from '../../compartido/dominio/dinero';

/**
 * Índice de códigos del PDF de cada marca para el pedido por encargo (D-91 a D-94, D-103,
 * D-109, D-111; docs/contrato-api/catalogos.md). La app lo descarga para buscar sin conexión;
 * el servidor vuelve a verificar código y precio al crear el pedido (RN-07). TypeScript puro.
 */

/** D-111: el código es la parte 1 o 2 de un SET de combinación (`grupo`, único en el catálogo). */
export interface CombinacionEncargo {
  readonly grupo: string;
  readonly parte: 1 | 2;
}

/**
 * D-119: dónde está impreso el código en su página, en porcentaje de la página (0 a 100, origen
 * arriba a la izquierda). La revista pone ahí el botón «Pedir».
 */
export interface ZonaCodigo {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

/** D-138: otra página donde aparece el mismo código, con su zona y el recorte de la foto allí. */
export interface UbicacionCodigo {
  readonly pagina: number;
  readonly zona: ZonaCodigo | null;
  readonly recorte: ZonaCodigo | null;
  /** D-169: el Vendedor dejó el botón de esta página donde quiere; ausente si no. */
  readonly botonFijo?: true;
}

/** D-169: la foto de un código que se toma de otra página (la bolsa de regalo, de su página principal). */
export interface FotoEnOtraPagina {
  readonly pagina: number;
  readonly recorte: ZonaCodigo;
}

/** Un código del índice tal como lo devuelve `GET /catalogos/{id}/codigos` al Cliente. */
export interface CodigoRemoto {
  readonly codigo: string;
  readonly nombre: string;
  /** D-153: descripción breve; `null` o ausente si no hay (o servidor anterior). */
  readonly descripcion?: string | null;
  readonly precio: string;
  readonly precioNormal: string | null;
  readonly pagina: number;
  readonly dosPorUno: boolean;
  readonly combinacion: CombinacionEncargo | null;
  /** D-119: `null` o ausente si el catálogo se leyó antes de la revista. */
  readonly zona?: ZonaCodigo | null;
  /** REV2 (D-131): color del tono, `#rrggbb`; `null` o ausente si no lo tiene. */
  readonly color?: string | null;
  /** REV2 (D-130): recuadro de la foto del producto en la página, en %. */
  readonly recorte?: ZonaCodigo | null;
  /** D-138: otras páginas donde aparece; ausente en un servidor anterior. */
  readonly ubicaciones?: readonly unknown[];
  /** D-167: el Vendedor fijó el botón; ausente en un servidor anterior. */
  readonly botonFijo?: unknown;
  /** D-172: la foto del tono en su página; ausente en un servidor anterior. */
  readonly muestra?: unknown;
  /** D-187: la foto que subió el Vendedor; ausente en un servidor anterior. */
  readonly foto?: unknown;
}

/** Un código del índice guardado en el celular, con su catálogo y su marca. */
export interface CodigoEncargo {
  readonly catalogoId: string;
  readonly catalogoNombre: string;
  readonly marcaId: string;
  readonly marcaNombre: string;
  readonly codigo: string;
  readonly nombre: string;
  /** D-153: descripción breve (qué es y para qué sirve, del catálogo); `null` si no hay. */
  readonly descripcion?: string | null;
  /** D-93: el que paga el Cliente (el de oferta si hay). */
  readonly precio: Dinero;
  /** D-93: solo referencia tachada; `null` si no hay oferta. */
  readonly precioNormal: Dinero | null;
  readonly pagina: number;
  readonly dosPorUno: boolean;
  readonly combinacion: CombinacionEncargo | null;
  /** D-119: dónde está impreso en la página; `null` si no se sabe (sin botón «Pedir»). */
  readonly zona: ZonaCodigo | null;
  /** REV2 (D-131): color del tono para la cuadrícula de la ficha; `null` = se muestra el nombre. */
  readonly color?: string | null;
  /** REV2 (D-130): recuadro de la foto del producto en la página; `null` = sin foto en la ficha. */
  readonly recorte?: ZonaCodigo | null;
  /** D-138: otras páginas donde aparece (también llevan botón «Pedir»). */
  readonly ubicaciones?: readonly UbicacionCodigo[];
  /** D-167: el Vendedor dejó el botón «Pedir» donde quiere: no se acomoda solo. */
  readonly botonFijo?: boolean;
  /** D-169: en otra página donde se repite, la foto de la ficha sale de esta página y recorte. */
  readonly fotoEn?: FotoEnOtraPagina;
  /** D-172: la foto del tono (uña, labio, base) en `pagina`, en %; `null` = se muestra su color. */
  readonly muestra?: ZonaCodigo | null;
  /** D-187: ruta de la foto que subió el Vendedor; `null` = se recorta de la página. */
  readonly foto?: string | null;
}

const FORMATO_FOTO = /^\/api\/v1\/imagenes\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/;

/** D-187: solo una foto pública de nuestra API (nunca una dirección de otro sitio), o `null`. */
export function fotoValida(valor: unknown): string | null {
  return typeof valor === 'string' && FORMATO_FOTO.test(valor) ? valor : null;
}

const FORMATO_COLOR = /^#[0-9a-f]{6}$/i;
/** D-153: largo máximo de la descripción (igual que en el servidor). */
const LONGITUD_MAXIMA_DESCRIPCION = 300;

/** D-153: texto de hasta 300 caracteres, o `null` (nunca se muestra un valor sin revisar). */
export function descripcionValida(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.replace(/\s+/g, ' ').trim();
  return texto === '' ? null : [...texto].slice(0, LONGITUD_MAXIMA_DESCRIPCION).join('');
}

/** REV2: un color válido en minúsculas, o `null` (nunca se pinta un valor del servidor sin revisar). */
export function colorValido(valor: unknown): string | null {
  return typeof valor === 'string' && FORMATO_COLOR.test(valor) ? valor.toLowerCase() : null;
}

/** D-94: lo pedido por código siempre se puede agregar, con este aviso. */
export const AVISO_POR_ENCARGO = 'Por encargo: tu vendedor confirma la disponibilidad con la marca.';
/** D-171. */
export const NOTA_DOS_POR_UNO = 'Oferta 2x1: pagas uno y te llevas dos.';

const FORMATO_CODIGO = /^[A-Z0-9]{1,20}$/;

/**
 * Normaliza el código como lo hace el servidor: sin espacios y en mayúsculas. Devuelve `null`
 * si tiene símbolos o es demasiado largo (`CÓD. 2037` no es un código).
 */
export function normalizarCodigoEncargo(texto: string): string | null {
  const limpio = texto.replace(/\s+/g, '').toUpperCase();
  return FORMATO_CODIGO.test(limpio) ? limpio : null;
}

/** D-165: el tono o color que el servidor deja al inicio de la descripción («Tono: Malvalate. Cont. 2 g.»). */
const TONO_EN_DESCRIPCION = /^(?:Tono|Color):\s*([^.]+?)\s*\./;

/** D-165: el tono de la descripción de un código; `null` si no lo dice. */
export function tonoDe(codigo: CodigoEncargo): string | null {
  return TONO_EN_DESCRIPCION.exec(codigo.descripcion?.trim() ?? '')?.[1] ?? null;
}

/**
 * D-171: el nombre que va en el pedido, siempre con su tono: «Esmalte de Uñas – Rojo Carmesí» aunque el
 * catálogo lo diga solo en la descripción. Igual que en el servidor.
 */
export function nombreConTono(codigo: CodigoEncargo): string {
  const tono = tonoDe(codigo);
  return tono === null || codigo.nombre.toLowerCase().includes(tono.toLowerCase()) ? codigo.nombre : `${codigo.nombre} – ${tono}`;
}

const REGALO_EN_DESCRIPCION = /¡GRATIS!\s+(.+?)\.(?:\s+Cont\.\s*([\d.,]+\s*(?:ml|g))\b)?/u;

/** D-182: «¡GRATIS! Loción Perfumada. Cont. 200 ml.» → «Loción Perfumada, 200 ml»; igual que en el servidor. */
export function regaloDe(codigo: CodigoEncargo): string | null {
  const [, nombre, contenido] = REGALO_EN_DESCRIPCION.exec(codigo.descripcion ?? '') ?? [];
  if (nombre === undefined) return null;
  return contenido === undefined ? nombre : `${nombre}, ${contenido}`;
}

/** D-171: así empieza el nombre de una línea 2x1 («2x1: Mango + Berry»), igual que en el servidor. */
const PREFIJO_DOS_POR_UNO = '2x1: ';

/** La línea es el 1.º y el 2.º de una oferta 2x1. */
export function esParDosPorUno(nombre: string): boolean {
  return nombre.startsWith(PREFIJO_DOS_POR_UNO);
}

/** D-103, D-171: «Set: Ccori Parfum + Loción» o «2x1: Mango + Berry» → sus partes; otro nombre → `[]`. */
export function partesDelSet(nombre: string): readonly string[] {
  const prefijo = ['Set: ', PREFIJO_DOS_POR_UNO].find((p) => nombre.startsWith(p));
  return prefijo
    ? nombre
        .slice(prefijo.length)
        .split(' + ')
        .map((p) => p.trim())
        .filter((p) => p !== '')
    : [];
}

/**
 * D-171: el 1.º y el 2.º de una oferta 2x1 (se puede repetir el mismo): los dos de la misma página del
 * catálogo y al mismo precio, que se cobra una sola vez. El servidor aplica la misma regla.
 */
export function formanDosPorUno(a: CodigoEncargo, b: CodigoEncargo): boolean {
  return (
    a.catalogoId === b.catalogoId &&
    a.dosPorUno &&
    b.dosPorUno &&
    a.combinacion === null &&
    b.combinacion === null &&
    a.pagina === b.pagina &&
    a.precio.igualA(b.precio)
  );
}

/**
 * D-111, D-171: con qué se completa un código: la otra parte de su SET o, en una oferta 2x1, todos
 * los productos de la oferta (también él mismo). Vacío si se pide solo.
 */
export function otraParteDe(
  codigo: CodigoEncargo,
  delCatalogo: readonly CodigoEncargo[],
): CodigoEncargo[] {
  if (codigo.dosPorUno && codigo.combinacion === null) return delCatalogo.filter((c) => formanDosPorUno(codigo, c));
  const combinacion = codigo.combinacion;
  if (combinacion === null) return [];
  return delCatalogo.filter(
    (c) =>
      c.catalogoId === codigo.catalogoId &&
      c.combinacion?.grupo === combinacion.grupo &&
      c.combinacion.parte !== combinacion.parte,
  );
}

/** D-111: los dos códigos forman un SET válido (mismo catálogo y grupo, partes distintas). */
export function formanUnSet(a: CodigoEncargo, b: CodigoEncargo): boolean {
  return (
    a.catalogoId === b.catalogoId &&
    a.combinacion !== null &&
    b.combinacion !== null &&
    a.combinacion.grupo === b.combinacion.grupo &&
    a.combinacion.parte !== b.combinacion.parte
  );
}

/** Nombre de la línea del 1.º y el 2.º de una oferta 2x1. */
export function nombreDelDosPorUno(a: CodigoEncargo, b: CodigoEncargo): string {
  return `${PREFIJO_DOS_POR_UNO}${nombreConTono(a)} + ${nombreConTono(b)}`;
}

/** Nombre de la línea de un SET de combinación, con la parte 1 primero. */
export function nombreDelSet(a: CodigoEncargo, b: CodigoEncargo): string {
  const [primero, segundo] = a.combinacion?.parte === 1 ? [a, b] : [b, a];
  return `Set: ${nombreConTono(primero)} + ${nombreConTono(segundo)}`;
}

function esTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim() !== '';
}

function esDinero(valor: unknown): valor is string {
  if (typeof valor !== 'string') return false;
  try {
    return !Dinero.desdeTexto(valor).esCero();
  } catch {
    return false;
  }
}

function esCombinacion(valor: unknown): valor is CombinacionEncargo | null {
  if (valor === null) return true;
  if (typeof valor !== 'object') return false;
  const c = valor as Record<string, unknown>;
  return esTexto(c['grupo']) && (c['parte'] === 1 || c['parte'] === 2);
}

function esPorcentaje(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 && valor <= 100;
}

/** D-119: una zona válida está dentro de la página y tiene tamaño. */
export function esZonaCodigo(valor: unknown): valor is ZonaCodigo {
  if (typeof valor !== 'object' || valor === null) return false;
  const z = valor as Record<string, unknown>;
  return (
    esPorcentaje(z['x']) &&
    esPorcentaje(z['y']) &&
    esPorcentaje(z['ancho']) &&
    esPorcentaje(z['alto']) &&
    z['ancho'] > 0 &&
    z['alto'] > 0 &&
    z['x'] + z['ancho'] <= 100.01 &&
    z['y'] + z['alto'] <= 100.01
  );
}

/** Valida un elemento del índice que llega del servidor (nunca se confía a ciegas). */
export function esCodigoRemoto(valor: unknown): valor is CodigoRemoto {
  if (typeof valor !== 'object' || valor === null) return false;
  const c = valor as Record<string, unknown>;
  return (
    typeof c['codigo'] === 'string' &&
    FORMATO_CODIGO.test(c['codigo']) &&
    esTexto(c['nombre']) &&
    esDinero(c['precio']) &&
    (c['precioNormal'] === null || esDinero(c['precioNormal'])) &&
    typeof c['pagina'] === 'number' &&
    Number.isSafeInteger(c['pagina']) &&
    typeof c['dosPorUno'] === 'boolean' &&
    // La `zona` no se exige: si viene dañada, el código se queda sin botón (`aCodigoEncargo`).
    esCombinacion(c['combinacion'])
  );
}

/** Convierte un código del servidor en uno del índice local, con su catálogo y marca. */
export function aCodigoEncargo(
  remoto: CodigoRemoto,
  catalogo: { readonly id: string; readonly nombre: string; readonly marcaId: string; readonly marcaNombre: string },
): CodigoEncargo {
  return {
    catalogoId: catalogo.id,
    catalogoNombre: catalogo.nombre,
    marcaId: catalogo.marcaId,
    marcaNombre: catalogo.marcaNombre,
    codigo: remoto.codigo,
    nombre: remoto.nombre,
    descripcion: descripcionValida(remoto.descripcion),
    precio: Dinero.desdeTexto(remoto.precio),
    precioNormal: remoto.precioNormal === null ? null : Dinero.desdeTexto(remoto.precioNormal),
    pagina: remoto.pagina,
    dosPorUno: remoto.dosPorUno,
    combinacion: remoto.combinacion,
    zona: esZonaCodigo(remoto.zona) ? remoto.zona : null,
    color: colorValido(remoto.color),
    recorte: esZonaCodigo(remoto.recorte) ? remoto.recorte : null,
    ubicaciones: ubicacionesValidas(remoto.ubicaciones),
    botonFijo: remoto.botonFijo === true,
    muestra: esZonaCodigo(remoto.muestra) ? remoto.muestra : null,
    foto: fotoValida(remoto.foto),
  };
}

/** D-138: solo las ubicaciones bien formadas (nunca se confía a ciegas en el servidor). */
export function ubicacionesValidas(valor: unknown): UbicacionCodigo[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((u: unknown): UbicacionCodigo[] => {
    if (typeof u !== 'object' || u === null) return [];
    const r = u as Record<string, unknown>;
    const pagina = r['pagina'];
    if (typeof pagina !== 'number' || !Number.isSafeInteger(pagina) || pagina < 1) return [];
    return [
      {
        pagina,
        zona: esZonaCodigo(r['zona']) ? r['zona'] : null,
        recorte: esZonaCodigo(r['recorte']) ? r['recorte'] : null,
        ...(r['botonFijo'] === true ? { botonFijo: true as const } : {}),
      },
    ];
  });
}

/**
 * D-138: el código visto en la página `pagina`: en su página principal tal cual; en otra página
 * donde aparece, con la zona y el recorte de allí. `null` si no aparece en esa página.
 */
export function codigoEnPagina(codigo: CodigoEncargo, pagina: number): CodigoEncargo | null {
  if (codigo.pagina === pagina) return codigo;
  const otra = codigo.ubicaciones?.find((u) => u.pagina === pagina);
  if (!otra) return null;
  // D-169: en cada página el botón tiene su lugar y queda fijo si el Vendedor lo movió allí.
  const enEsta: CodigoEncargo = {
    ...codigo,
    pagina,
    zona: otra.zona,
    recorte: otra.recorte,
    botonFijo: otra.botonFijo === true,
    // D-172: la foto del tono está en su página principal, no en esta.
    muestra: null,
  };
  // D-169: la bolsa de regalo se ve mejor en su página principal (C13 p. 3): de allí sale su foto.
  return FOTO_DE_SU_PAGINA.test(codigo.nombre) && codigo.recorte
    ? { ...enEsta, fotoEn: { pagina: codigo.pagina, recorte: codigo.recorte } }
    : enEsta;
}

/** D-169: productos cuya foto se toma siempre de su página principal (por ahora, las bolsas de regalo). */
const FOTO_DE_SU_PAGINA = /^bolsas?\s+de\s+regalo\b/i;

/** D-169: la página de la que sale la foto de este código (la suya o la de `fotoEn`). */
export function paginaDeLaFoto(codigo: CodigoEncargo): number {
  return codigo.fotoEn?.pagina ?? codigo.pagina;
}
