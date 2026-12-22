import { Dinero } from '../../compartido/dominio/dinero';
import { precioEnTexto } from '../../productos/dominio/producto';

/** Un límite de precio: «hasta $20» incluye los $20; «menos de $20», no. */
export interface LimitePrecio {
  readonly monto: Dinero;
  readonly incluido: boolean;
}

/** El precio que pide el Cliente; al menos uno de los dos límites no es `null`. */
export interface PrecioPedido {
  readonly minimo: LimitePrecio | null;
  readonly maximo: LimitePrecio | null;
}

// Un número que no sea una medida: «hasta 50 ml» no es un precio.
const MONTO =
  '(?:\\$|usd)?\\s*(\\d{1,5}(?:[.,]\\d{1,2})?)(?![\\d.,]*\\d)(?!\\s*(?:ml|g|gr|gramos|kg|cm|mm|ganchos)\\b)\\s*(?:dolares\\b|dolar\\b|usd\\b|\\$)?';

const RANGO = new RegExp(`\\b(?:entre|de|desde)\\s*${MONTO}\\s*(?:y|a|hasta)\\s*${MONTO}`);
const MENOS_DE = new RegExp(`\\b(?:menos de|menor(?:es)? (?:a|de|que)|por debajo de|debajo de)\\s*${MONTO}`);
const HASTA = new RegExp(
  `\\b(?:hasta|maximo(?: de)?|no mas de|no (?:pasen?|cuesten? mas|superen?|valgan? mas)(?: de)?|presupuesto(?: es)?(?: de)?)\\s*${MONTO}`,
);
const MAS_DE = new RegExp(`\\b(?:mas de|mayor(?:es)? (?:a|de|que)|por encima de|encima de|arriba de)\\s*${MONTO}`);
const DESDE = new RegExp(`\\b(?:desde|minimo(?: de)?|a partir de)\\s*${MONTO}`);
/** «Perfumes de $50» o «tengo 50 dólares»: se entiende como «hasta» y la respuesta lo dice. */
const SOLO_MONTO =
  /(?:\$|\busd)\s*(\d{1,5}(?:[.,]\d{1,2})?)(?![\d.,]*\d)(?:\s*(?:dolares|dolar|usd)\b)?|\b(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:(?:dolares|dolar|usd)\b|\$)/;

function aDinero(texto: string | undefined): Dinero {
  const [enteros, decimales = ''] = (texto ?? '0').split(/[.,]/);
  return Dinero.desdeTexto(`${Number(enteros)}.${decimales.padEnd(2, '0')}`);
}

const limite = (texto: string | undefined, incluido: boolean): LimitePrecio => ({ monto: aDinero(texto), incluido });

/** Separa el precio del resto de la pregunta (ya sin tildes y en minúsculas). */
export function separarPrecio(clave: string): { readonly resto: string; readonly precio: PrecioPedido | null } {
  const formas: readonly (readonly [RegExp, (p: RegExpExecArray) => PrecioPedido])[] = [
    [
      RANGO,
      (p) => {
        const [a, b] = [limite(p[1], true), limite(p[2], true)];
        return a.monto.centavos <= b.monto.centavos ? { minimo: a, maximo: b } : { minimo: b, maximo: a };
      },
    ],
    [MENOS_DE, (p) => ({ minimo: null, maximo: limite(p[1], false) })],
    [HASTA, (p) => ({ minimo: null, maximo: limite(p[1], true) })],
    [MAS_DE, (p) => ({ minimo: limite(p[1], false), maximo: null })],
    [DESDE, (p) => ({ minimo: limite(p[1], true), maximo: null })],
    [SOLO_MONTO, (p) => ({ minimo: null, maximo: limite(p[1] ?? p[2], true) })],
  ];
  for (const [forma, convertir] of formas) {
    const partes = forma.exec(clave);
    if (partes !== null) return { resto: clave.replace(partes[0], ' '), precio: convertir(partes) };
  }
  return { resto: clave, precio: null };
}

export function cumplePrecio(monto: Dinero, { minimo, maximo }: PrecioPedido): boolean {
  const sobreMinimo =
    minimo === null ||
    (minimo.incluido ? monto.centavos >= minimo.monto.centavos : monto.centavos > minimo.monto.centavos);
  const bajoMaximo =
    maximo === null ||
    (maximo.incluido ? monto.centavos <= maximo.monto.centavos : monto.centavos < maximo.monto.centavos);
  return sobreMinimo && bajoMaximo;
}

/** Cuánto se aleja un precio de lo pedido, en centavos (0 si cumple). */
export function distanciaAlPrecio(monto: Dinero, precio: PrecioPedido): number {
  if (cumplePrecio(monto, precio)) return 0;
  const limites = [precio.minimo, precio.maximo].filter((l) => l !== null);
  return Math.min(...limites.map((l) => Math.abs(monto.centavos - l.monto.centavos)));
}

/** «hasta $30.00», «entre $30.00 y $50.00»… */
export function precioPedidoEnTexto({ minimo, maximo }: PrecioPedido): string {
  if (minimo !== null && maximo !== null) {
    return `entre ${precioEnTexto(minimo.monto)} y ${precioEnTexto(maximo.monto)}`;
  }
  if (maximo !== null) return `${maximo.incluido ? 'hasta' : 'de menos de'} ${precioEnTexto(maximo.monto)}`;
  return minimo === null ? '' : `${minimo.incluido ? 'desde' : 'de más de'} ${precioEnTexto(minimo.monto)}`;
}
