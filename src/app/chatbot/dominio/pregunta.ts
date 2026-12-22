import { claveDeBusqueda } from '../../productos/dominio/catalogo-local';
import { buscarGuia, Guia } from './guias';
import { PrecioPedido, separarPrecio } from './precio-pedido';

/**
 * Entiende la pregunta del Cliente (F10, D-179) con reglas y palabras clave, sin IA externa: así
 * funciona sin conexión (RF-BOT-02) y nunca inventa (RN-13). TypeScript puro.
 */

export type Aspecto = 'PRECIO' | 'DISPONIBILIDAD' | 'MARCA' | 'DESCRIPCION' | 'REPOSICION';

/** Lo que no es una consulta de productos se responde con un texto fijo. */
export type Tema = 'PRODUCTOS' | 'GUIA' | 'SALUDO' | 'GRACIAS' | 'AYUDA' | 'RECOMENDACION' | 'PAGO_O_PEDIDO';

export interface MarcaConocida {
  readonly id: string;
  readonly nombre: string;
}

export interface Pregunta {
  readonly texto: string;
  readonly tema: Tema;
  /** Pasos para usar la app, solo con el tema `GUIA` (D-180). */
  readonly guia: Guia | null;
  readonly aspectos: readonly Aspecto[];
  /** Palabras del producto, ya normalizadas y en el orden escrito. */
  readonly terminos: readonly string[];
  readonly marcas: readonly MarcaConocida[];
  /** Posible código de catálogo, en mayúsculas. */
  readonly codigo: string | null;
  /** Dijo «código» o «ref.»: si no existe, no se busca como nombre. */
  readonly codigoExplicito: boolean;
  /** Pidió solo lo que está en stock. */
  readonly soloStock: boolean;
  readonly precio: PrecioPedido | null;
  readonly masBaratos: boolean;
  /** RN-14: pide reservar o asegurar existencias futuras. */
  readonly pideGarantia: boolean;
}

/** Largo máximo de una pregunta (el campo no deja escribir más). */
export const LARGO_MAXIMO_PREGUNTA = 200;

const palabras = (texto: string): ReadonlySet<string> => new Set(texto.trim().split(/\s+/));

const PALABRAS_POR_ASPECTO: Readonly<Record<Aspecto, ReadonlySet<string>>> = {
  PRECIO: palabras('precio precios cuesta cuestan vale valen cuanto cuanta costo costos costaria valor'),
  DISPONIBILIDAD: palabras(
    'cuantos cuantas unidad unidades stock disponible disponibles disponibilidad existencia existencias queda quedan inventario inmediata entrega',
  ),
  MARCA: palabras('marca marcas'),
  DESCRIPCION: palabras(
    'descripcion caracteristica caracteristicas describe describeme detalle detalles contenido trae incluye',
  ),
  REPOSICION: palabras(
    'reposicion repone reponen repondra repondran reponer vuelve vuelven volvera volveran llega llegan llegara llegaran cuando',
  ),
};

const PALABRAS_DE_STOCK = palabras('stock inventario inmediata');

const PALABRAS_DE_GARANTIA =
  /^(garantiz\w*|asegur\w*|habra|tendras|tendran|seguira|seguiran|manana|reserv\w*|apart(a|ar|as|ame|arme|en))$/;

/** Palabras que no ayudan a encontrar un producto. */
const SIN_SIGNIFICADO = palabras(`
  a al algo algun alguna algunas alguno algunos aqui articulo articulos asi buenas bueno buenos busca buscando buscar
  busco catalogo catalogos como con cosa cosas cual cuales cueste cuesten da dame de decir decirme del dia dias dime dolar dolares e
  el ella en ensename entre es esa ese eso esos esas esta estan estas este esto estos existe existen favor fecha gracias gustaria
  hay hola informacion info la las le lo los mas me mi mis muestra muestrame mostrar mucha muchas mucho muchos necesito no noches ok bien nuevo nuevos o
  opciones otra otras otro otros para pero podria podrias por porfa porfavor pregunta presupuesto producto productos puede pueden
  puedes puedo que quiero quisiera saber se semana ser si sobre son su sus tal tardes te tenga tengan tengo tendra
  tiene tienen tienes todo todos toda todas tu tus u un una unas uno unos usd usted va van vende venden vender vendes ver y
  ya
`);

const TEMA_PAGO_O_PEDIDO =
  /\b(pago|pagos|pague|pagado|pagar|pagarte|pagarle|comprobante|comprobantes|transferencia|transferencias|transferi|deposito|deposite|payphone|pedido|pedidos|confirm\w*)\b/;
const TEMA_SALUDO = /\b(hola|buenas|buenos|saludos|hey)\b/;
const TEMA_RECOMENDACION = /\b(recom(iend|end)\w*|regal(o|os|ar|arle)|mejor|mejores|aconsej\w*|suger\w*|sugier\w*)\b/;
const TEMA_GRACIAS = /\bgracias\b/;
const TEMA_AYUDA = /\b(ayuda|ayudame|ayudar|ayudas)\b|que (puedes|sabes) hacer|como funcionas?/;

/** Formas comunes de llamar a lo que el catálogo nombra de otra manera. */
const SINONIMOS: readonly (readonly [RegExp, string])[] = [
  [/\b(lapiz|lapices|barra|barras|pinta) (labial|labiales|de labios|labios)\b/g, 'labial'],
  [/\bpintalabios\b/g, 'labial'],
  [/\b(pinta|pintura|pinturas) (de )?unas\b|\bpintaunas\b/g, 'esmalte'],
  [/\bmascaras? (de|para) (las )?pestanas\b/g, 'rimel'],
];

/** Todo el mensaje es una despedida («chao», «adiós, gracias», «salir»); «salir de mi cuenta» no lo es. */
const DESPEDIDA =
  /^((ok|okey|listo|bueno|ya|gracias|muchas|mil) )*(cha+[ou]+|adio+s+|bye|salir|salir del chat(bot)?|quiero salir|hasta (luego|pronto|manana)|nos vemos)( (chao|adios|bye|gracias|muchas|por todo))*$/;

/** D-186: el Cliente se despide y el chat se cierra. */
export function esDespedida(texto: string): boolean {
  return DESPEDIDA.test(normalizarTexto(texto));
}

/** Pide ver primero lo de menor precio. */
const BARATO = /^(barat|economic)[oa]s?$/;

const MENCIONA_CODIGO = /\b(codigos?|cod|ref|referencias?)\b/;
const FORMATO_CODIGO = /^(?=.*\d)[a-z0-9]{2,20}$/;

/** Texto sin tildes ni signos, en minúsculas: «L'Bel» → «lbel». */
export function normalizarTexto(texto: string): string {
  return claveDeBusqueda(texto)
    .replace(/['’´`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function palabrasDe(texto: string): readonly string[] {
  const normal = normalizarTexto(texto);
  return normal === '' ? [] : normal.split(' ');
}

function separarMarcas(
  texto: string,
  conocidas: readonly MarcaConocida[],
): { readonly resto: string; readonly marcas: readonly MarcaConocida[] } {
  let resto = ` ${texto} `;
  const marcas: MarcaConocida[] = [];
  for (const marca of conocidas) {
    const nombre = normalizarTexto(marca.nombre);
    if (nombre === '' || !resto.includes(` ${nombre} `)) continue;
    marcas.push(marca);
    resto = resto.split(` ${nombre} `).join('  ');
  }
  return { resto, marcas };
}

export function interpretarPregunta(texto: string, conocidas: readonly MarcaConocida[]): Pregunta {
  const original = texto.trim().slice(0, LARGO_MAXIMO_PREGUNTA);
  const { resto: sinPrecio, precio } = separarPrecio(claveDeBusqueda(original));
  const normal = SINONIMOS.reduce((t, [forma, nombre]) => t.replace(forma, nombre), normalizarTexto(sinPrecio));
  const { resto, marcas } = separarMarcas(normal, conocidas);
  const todas = resto.split(' ').filter((p) => p !== '');

  const codigoExplicito = MENCIONA_CODIGO.test(resto);
  const aspectos = (Object.keys(PALABRAS_POR_ASPECTO) as Aspecto[]).filter((aspecto) =>
    todas.some((p) => PALABRAS_POR_ASPECTO[aspecto].has(p)),
  );
  // «Talla M» y «copa A»: la letra importa aunque suelta no signifique nada.
  const esTalla = (i: number) => /^(talla|copa)$/.test(todas[i - 1] ?? '');
  const utiles = todas.filter(
    (p, i) =>
      esTalla(i) ||
      (!SIN_SIGNIFICADO.has(p) &&
      (p.length > 1 || /\d/.test(p)) &&
      !MENCIONA_CODIGO.test(p) &&
      !PALABRAS_DE_GARANTIA.test(p) &&
      !Object.values(PALABRAS_POR_ASPECTO).some((lista) => lista.has(p))),
  );
  const candidato = utiles.find((p) => FORMATO_CODIGO.test(p)) ?? null;
  const codigo = candidato !== null && (codigoExplicito || utiles.length === 1) ? candidato.toUpperCase() : null;
  const terminos = utiles.filter((p) => !TEMA_RECOMENDACION.test(p) && !BARATO.test(p));

  const conProducto = terminos.length > 0 || marcas.length > 0 || precio !== null || aspectos.length > 0;
  let tema: Tema = 'PRODUCTOS';
  const guia = buscarGuia(normalizarTexto(original));
  if (guia !== null) tema = 'GUIA';
  else if (TEMA_PAGO_O_PEDIDO.test(normal)) tema = 'PAGO_O_PEDIDO';
  else if (TEMA_AYUDA.test(normal)) tema = 'AYUDA';
  else if (!conProducto && TEMA_RECOMENDACION.test(normal)) tema = 'RECOMENDACION';
  else if (!conProducto && TEMA_GRACIAS.test(normal)) tema = 'GRACIAS';
  else if (!conProducto && TEMA_SALUDO.test(normal)) tema = 'SALUDO';

  return {
    texto: original,
    tema,
    guia,
    aspectos,
    terminos,
    marcas,
    codigo,
    codigoExplicito,
    soloStock: todas.some((p) => PALABRAS_DE_STOCK.has(p)),
    precio,
    masBaratos: todas.some((p) => BARATO.test(p)),
    pideGarantia: todas.some((p) => PALABRAS_DE_GARANTIA.test(p)),
  };
}
