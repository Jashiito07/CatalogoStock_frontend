import { CodigoEncargo, codigoEnPagina, ZonaCodigo } from './codigo-encargo';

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

/** Diferencia de altura (en %) que todavía cuenta como la misma fila de la página. */
const MISMA_FILA = 1.5;

function porPosicion(a: CodigoEncargo, b: CodigoEncargo): number {
  const za = a.zona;
  const zb = b.zona;
  if (za === null || zb === null) return a.codigo.localeCompare(b.codigo);
  // En la misma fila impresa (un poco más arriba o más abajo), de izquierda a derecha.
  const misma = Math.abs(za.y - zb.y) < MISMA_FILA;
  return (misma ? 0 : za.y - zb.y) || za.x - zb.x || a.codigo.localeCompare(b.codigo);
}

function unirZonas(zonas: readonly ZonaCodigo[]): ZonaCodigo {
  const x = Math.min(...zonas.map((z) => z.x));
  const y = Math.min(...zonas.map((z) => z.y));
  const derecha = Math.max(...zonas.map((z) => z.x + z.ancho));
  const abajo = Math.max(...zonas.map((z) => z.y + z.alto));
  return { x, y, ancho: derecha - x, alto: abajo - y };
}

/** Palabras en común al inicio de dos nombres. */
function prefijoComun(a: readonly string[], b: readonly string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n].toLocaleLowerCase('es') === b[n].toLocaleLowerCase('es')) n++;
  return n;
}

const PALABRAS_FAMILIA = 2;
const SIN_NOMBRE = /^sin nombre\b/i;

interface Grupo {
  nombre: string;
  codigos: CodigoEncargo[];
}

/** El grupo se puede unir a una familia: sin tonos propios, sin SET ni 2x1 y con nombre leído. */
function esUnible(grupo: Grupo): boolean {
  return grupo.codigos.every(
    (c) =>
      partesDelNombre(c.nombre).opcion === null &&
      c.combinacion === null &&
      !c.dosPorUno &&
      !SIN_NOMBRE.test(c.nombre),
  );
}

/**
 * REV2: une en una familia los productos de la página con el mismo precio cuyo nombre empieza igual
 * (al menos dos palabras): «Yanbal Kids Colonia Niñas» y «… Niños», «Pulsera Soy Glow» y «… Sexy».
 * Así hay un solo «Pedir» y la ficha deja elegir la versión, como en la revista de la marca.
 */
function unirFamilias(grupos: Grupo[]): Grupo[] {
  const resultado: Grupo[] = [];
  for (const grupo of grupos) {
    const familia = esUnible(grupo)
      ? resultado.find((f) => {
          if (!esUnible(f)) return false;
          const [a] = f.codigos;
          const [b] = grupo.codigos;
          if (!a.precio.igualA(b.precio)) return false;
          return prefijoComun(f.nombre.split(/\s+/), grupo.nombre.split(/\s+/)) >= PALABRAS_FAMILIA;
        })
      : undefined;
    if (familia) {
      const palabras = familia.nombre.split(/\s+/);
      familia.nombre = palabras.slice(0, prefijoComun(palabras, grupo.nombre.split(/\s+/))).join(' ');
      familia.codigos.push(...grupo.codigos);
    } else {
      resultado.push({ nombre: grupo.nombre, codigos: [...grupo.codigos] });
    }
  }
  return resultado;
}

/** Los botones «Pedir» de una página (D-119, D-138). Un código sin zona no tiene botón (se pide por código). */
export function botonesDePagina(codigos: readonly CodigoEncargo[], pagina: number): BotonPedir[] {
  const grupos = new Map<string, Grupo>();
  for (const original of codigos) {
    // D-138: también los códigos que aparecen en esta página y tienen su página principal en otra.
    const codigo = codigoEnPagina(original, pagina);
    if (codigo === null || codigo.zona === null) continue;
    const clave = claveDeProducto(codigo);
    const grupo = grupos.get(clave);
    if (grupo) grupo.codigos.push(codigo);
    else grupos.set(clave, { nombre: partesDelNombre(codigo.nombre).producto, codigos: [codigo] });
  }
  return unirFamilias([...grupos.values()])
    .map((grupo): BotonPedir => {
      // Las opciones con nombre propio («Ultra Red») van antes que la que se llama como el producto.
      const sinNombre = (c: CodigoEncargo) => (partesDelNombre(c.nombre).opcion === null ? 1 : 0);
      const opciones = [...grupo.codigos].sort((a, b) => sinNombre(a) - sinNombre(b) || porPosicion(a, b));
      return {
        id: `${pagina}:${opciones[0].codigo}`,
        pagina,
        zona: unirZonas(opciones.flatMap((c) => (c.zona ? [c.zona] : []))),
        nombre: grupo.nombre,
        opciones,
      };
    })
    .sort((a, b) => a.zona.y - b.zona.y || a.zona.x - b.zona.x);
}

/**
 * REV2: el nombre de una opción dentro de su botón: lo que sigue al nombre del producto
 * («Chocolate Mousse», «Niñas»). Si el código se llama igual que el producto, «Código 5164».
 */
export function etiquetaEn(boton: BotonPedir, codigo: CodigoEncargo): string {
  const propia = partesDelNombre(codigo.nombre).opcion;
  if (propia !== null) return propia;
  const nombre = codigo.nombre.trim();
  if (nombre.toLocaleLowerCase('es').startsWith(boton.nombre.toLocaleLowerCase('es'))) {
    const resto = nombre.slice(boton.nombre.length).replace(/^[\s:·–—-]+/, '').trim();
    return resto.length > 0 ? resto : `Código ${codigo.codigo}`;
  }
  return nombre;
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

/**
 * D-139: a qué altura de la foto va el botón (en fracción de su alto). El recorte es el área de la
 * foto del producto, así que el botón va un poco arriba del centro, sobre el producto.
 */
const ALTURA_EN_FOTO = 0.42;

/**
 * REV2/D-139: dónde va el botón «Pedir»: sobre la foto del producto, al centro, como en la revista de
 * la marca. Si ningún código tiene recorte de foto, en el centro de donde está impreso.
 */
export function puntoDelBoton(boton: BotonPedir): { readonly x: number; readonly y: number } {
  const foto = boton.opciones.find((c) => c.recorte)?.recorte;
  if (!foto) return centroDelBoton(boton.zona);
  return centroDelBoton({ x: foto.x, y: foto.y + foto.alto * ALTURA_EN_FOTO, ancho: foto.ancho, alto: 0 });
}

/**
 * REV2/D-160: lo que ocupa el botón «Pedir» en la página del celular, en % (el círculo con la manito
 * y algo de aire; la palabra «Pedir» se abre por momentos). Sirve para que dos botones
 * nunca queden uno encima del otro.
 */
export const ANCHO_PILDORA = 13;
export const ALTO_PILDORA = 4.5;

export interface BotonColocado {
  readonly boton: BotonPedir;
  readonly x: number;
  readonly y: number;
}

function chocan(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.x - b.x) < ANCHO_PILDORA && Math.abs(a.y - b.y) < ALTO_PILDORA;
}

/**
 * REV2: dónde va cada botón de la página. Empieza sobre la foto del producto y, si choca con uno ya
 * puesto, prueba más abajo, más arriba y a los lados, hasta encontrar un sitio libre en la página.
 */
export function colocarBotones(botones: readonly BotonPedir[]): BotonColocado[] {
  const limitar = (valor: number, margen: number) => Math.min(100 - margen, Math.max(margen, valor));
  const puestos: BotonColocado[] = [];
  for (const boton of botones) {
    const base = puntoDelBoton(boton);
    const intentos: { x: number; y: number }[] = [base];
    for (let paso = 1; paso <= 12; paso++) {
      const dy = paso * ALTO_PILDORA;
      const dx = paso * (ANCHO_PILDORA / 2);
      intentos.push(
        { x: base.x, y: base.y + dy },
        { x: base.x, y: base.y - dy },
        { x: base.x + dx, y: base.y },
        { x: base.x - dx, y: base.y },
      );
    }
    const libre =
      intentos
        .map((p) => ({ x: limitar(p.x, ANCHO_PILDORA / 2), y: limitar(p.y, ALTO_PILDORA / 2) }))
        .find((p) => puestos.every((q) => !chocan(p, q))) ?? base;
    puestos.push({ boton, ...libre });
  }
  return puestos;
}

/** Proporción de una página de revista (ancho / alto) cuando todavía no se conoce la imagen. */
export const PROPORCION_PAGINA = 1400 / 1812;

/**
 * REV2 (D-130): el recuadro de la foto del producto en la página. Sale del recorte que guardó el
 * servidor (o que corrigió el Vendedor); si no hay, un recuadro alrededor de donde está impreso.
 */
export function recorteDe(boton: BotonPedir, elegido?: CodigoEncargo): ZonaCodigo {
  const propio = elegido?.recorte ?? boton.opciones.find((c) => c.recorte)?.recorte;
  if (propio) return propio;
  const ancho = Math.min(100, Math.max(30, boton.zona.ancho + 10));
  const alto = Math.min(100, Math.max(24, boton.zona.alto + 16));
  const x = Math.min(100 - ancho, Math.max(0, boton.zona.x + boton.zona.ancho / 2 - ancho / 2));
  const y = Math.min(100 - alto, Math.max(0, boton.zona.y + boton.zona.alto / 2 - alto * 0.7));
  return { x, y, ancho, alto };
}

/**
 * D-160: el recorte llevado a un cuadro parejo (1:1 en pantalla), con el producto entero y centrado:
 * se suma fondo a los lados (o arriba y abajo) sin salirse de la página. Así un tubo alto no queda
 * estirado ni cortado en la ficha.
 */
export function recorteCuadrado(recorte: ZonaCodigo): ZonaCodigo {
  const proporcion = (recorte.ancho * PROPORCION_PAGINA) / recorte.alto;
  let { ancho, alto } = recorte;
  if (proporcion < 1) ancho = Math.min(100, recorte.alto / PROPORCION_PAGINA);
  else alto = Math.min(100, recorte.ancho * PROPORCION_PAGINA);
  const centrar = (inicio: number, largo: number, nuevo: number) =>
    Math.min(100 - nuevo, Math.max(0, inicio + largo / 2 - nuevo / 2));
  return { x: centrar(recorte.x, recorte.ancho, ancho), y: centrar(recorte.y, recorte.alto, alto), ancho, alto };
}

/** Cómo pintar un recorte de la página como fondo CSS: tamaño, posición y proporción del cuadro. */
export function fondoDeRecorte(original: ZonaCodigo): {
  readonly tamanio: string;
  readonly posicion: string;
  readonly proporcion: number;
} {
  const recorte = recorteCuadrado(original);
  const pos = (inicio: number, largo: number) => (largo >= 100 ? 0 : (inicio / (100 - largo)) * 100);
  return {
    tamanio: `${(100 * 100) / recorte.ancho}% ${(100 * 100) / recorte.alto}%`,
    posicion: `${pos(recorte.x, recorte.ancho)}% ${pos(recorte.y, recorte.alto)}%`,
    proporcion: (recorte.ancho * PROPORCION_PAGINA) / recorte.alto,
  };
}
