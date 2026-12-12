import { CodigoEncargo, ZonaCodigo } from './codigo-encargo';

/**
 * Botones «Pedir» de la revista (D-119, parte D). El servidor sabe dónde está impreso cada código
 * en su página (`zona`); aquí se juntan los tonos, colores o tallas de un mismo producto en un
 * solo botón, como en la revista de la marca, y la tarjeta deja elegir la opción.
 * TypeScript puro (RNF-14).
 */

/** Un botón «Pedir» sobre una página, con las opciones que reúne. */
export interface BotonPedir {
  /** `<página>:<primer código>`: único en el catálogo. */
  readonly id: string;
  readonly pagina: number;
  /** Lo que ocupan juntas las zonas de sus opciones, en % de la página. */
  readonly zona: ZonaCodigo;
  /** Nombre del producto sin la opción («Base en Polvo» de «Base en Polvo – Tono 1»). */
  readonly nombre: string;
  /** Las opciones en el orden en que están impresas (de arriba abajo y de izquierda a derecha). */
  readonly opciones: readonly CodigoEncargo[];
}

/** Separa el producto de su opción: «Labial – Rosa» (Yanbal) o «Brasier · Copa B · Talla M» (Leonisa). */
const SEPARADOR_OPCION = /\s+[–—-]\s+|\s+·\s+/;

/** Nombre del producto y su opción; `opcion` es `null` si el nombre no trae una. */
export function partesDelNombre(nombre: string): { readonly producto: string; readonly opcion: string | null } {
  const separador = SEPARADOR_OPCION.exec(nombre);
  if (separador === null || separador.index === 0) return { producto: nombre, opcion: null };
  const opcion = nombre.slice(separador.index + separador[0].length).trim();
  return opcion === ''
    ? { producto: nombre, opcion: null }
    : { producto: nombre.slice(0, separador.index).trim(), opcion };
}

/** Texto de una opción en la tarjeta: «Tono 1»; si el nombre no trae opción, el nombre entero. */
export function etiquetaOpcion(codigo: CodigoEncargo): string {
  return partesDelNombre(codigo.nombre).opcion ?? codigo.nombre;
}

/**
 * Van en el mismo botón los códigos del mismo producto con el mismo precio y la misma oferta. Las
 * partes de un SET de combinación (D-111) nunca se mezclan entre sí.
 */
function claveDeProducto(codigo: CodigoEncargo): string {
  return [
    partesDelNombre(codigo.nombre).producto,
    codigo.precio.aTexto(),
    codigo.precioNormal?.aTexto() ?? '',
    codigo.dosPorUno ? '2x1' : '',
    codigo.combinacion ? `${codigo.combinacion.grupo}/${codigo.combinacion.parte}` : '',
  ].join('|');
}

function porPosicion(a: CodigoEncargo, b: CodigoEncargo): number {
  const za = a.zona;
  const zb = b.zona;
  if (za === null || zb === null) return a.codigo.localeCompare(b.codigo);
  return za.y - zb.y || za.x - zb.x || a.codigo.localeCompare(b.codigo);
}

function unirZonas(zonas: readonly ZonaCodigo[]): ZonaCodigo {
  const x = Math.min(...zonas.map((z) => z.x));
  const y = Math.min(...zonas.map((z) => z.y));
  const derecha = Math.max(...zonas.map((z) => z.x + z.ancho));
  const abajo = Math.max(...zonas.map((z) => z.y + z.alto));
  return { x, y, ancho: derecha - x, alto: abajo - y };
}

/** Los botones «Pedir» de una página. Un código sin zona no tiene botón (se pide por código). */
export function botonesDePagina(codigos: readonly CodigoEncargo[], pagina: number): BotonPedir[] {
  const grupos = new Map<string, CodigoEncargo[]>();
  for (const codigo of codigos) {
    if (codigo.pagina !== pagina || codigo.zona === null) continue;
    const clave = claveDeProducto(codigo);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(codigo);
    else grupos.set(clave, [codigo]);
  }
  return [...grupos.values()]
    .map((grupo) => [...grupo].sort(porPosicion))
    .map((opciones): BotonPedir => {
      const [primero] = opciones;
      return {
        id: `${pagina}:${primero.codigo}`,
        pagina,
        zona: unirZonas(opciones.flatMap((c) => (c.zona ? [c.zona] : []))),
        nombre: partesDelNombre(primero.nombre).producto,
        opciones,
      };
    })
    .sort((a, b) => a.zona.y - b.zona.y || a.zona.x - b.zona.x);
}

/** Márgenes (en %) para que el botón no se salga de la página. */
const MARGEN_X = 6;
const MARGEN_Y = 3;

/** Dónde va el centro del botón, en % de la página: en medio de la zona, sin salirse del borde. */
export function centroDelBoton(zona: ZonaCodigo): { readonly x: number; readonly y: number } {
  const limitar = (valor: number, margen: number) => Math.min(100 - margen, Math.max(margen, valor));
  return {
    x: limitar(zona.x + zona.ancho / 2, MARGEN_X),
    y: limitar(zona.y + zona.alto / 2, MARGEN_Y),
  };
}
