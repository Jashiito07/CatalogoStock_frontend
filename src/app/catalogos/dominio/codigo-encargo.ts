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
/** D-109. */
export const NOTA_DOS_POR_UNO = 'Producto en oferta 2x1 (cualquier combinación es posible).';

const FORMATO_CODIGO = /^[A-Z0-9]{1,20}$/;

/**
 * Normaliza el código como lo hace el servidor: sin espacios y en mayúsculas. Devuelve `null`
 * si tiene símbolos o es demasiado largo (`CÓD. 2037` no es un código).
 */
export function normalizarCodigoEncargo(texto: string): string | null {
  const limpio = texto.replace(/\s+/g, '').toUpperCase();
  return FORMATO_CODIGO.test(limpio) ? limpio : null;
}

/** D-103: «Set: Ccori Parfum 50 ml + Loción Perfumada 200 ml» → sus partes; otro nombre → `[]`. */
export function partesDelSet(nombre: string): readonly string[] {
  return nombre.startsWith('Set: ')
    ? nombre
        .slice('Set: '.length)
        .split(' + ')
        .map((p) => p.trim())
        .filter((p) => p !== '')
    : [];
}

/** D-111: las otras opciones del SET de un código (la otra parte del mismo grupo). */
export function otraParteDe(
  codigo: CodigoEncargo,
  delCatalogo: readonly CodigoEncargo[],
): CodigoEncargo[] {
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

/** Nombre de la línea de un SET de combinación, con la parte 1 primero. */
export function nombreDelSet(a: CodigoEncargo, b: CodigoEncargo): string {
  const [primero, segundo] = a.combinacion?.parte === 1 ? [a, b] : [b, a];
  return `Set: ${primero.nombre} + ${segundo.nombre}`;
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
    return [{ pagina, zona: esZonaCodigo(r['zona']) ? r['zona'] : null, recorte: esZonaCodigo(r['recorte']) ? r['recorte'] : null }];
  });
}

/**
 * D-138: el código visto en la página `pagina`: en su página principal tal cual; en otra página
 * donde aparece, con la zona y el recorte de allí. `null` si no aparece en esa página.
 */
export function codigoEnPagina(codigo: CodigoEncargo, pagina: number): CodigoEncargo | null {
  if (codigo.pagina === pagina) return codigo;
  const otra = codigo.ubicaciones?.find((u) => u.pagina === pagina);
  // D-167: el botón fijo es el de su página principal; en las otras se acomoda solo.
  return otra ? { ...codigo, pagina, zona: otra.zona, recorte: otra.recorte, botonFijo: false } : null;
}
