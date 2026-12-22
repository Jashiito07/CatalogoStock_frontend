import { Ficha } from './ficha';
import { cumplePrecio } from './precio-pedido';
import { palabrasDe, Pregunta } from './pregunta';

/** Ficha con sus palabras listas para comparar (se calculan una sola vez por descarga). */
export interface FichaIndexada {
  readonly ficha: Ficha;
  readonly nombre: readonly string[];
  readonly todo: readonly string[];
}

export interface ResultadoBusqueda {
  readonly fichas: readonly Ficha[];
  /** `false`: no hay coincidencia completa y son solo parecidos (se dice siempre, RN-13). */
  readonly exacta: boolean;
  /** Solo lo mencionan en su descripción: «protector solar» en un sérum que se usa antes del protector. */
  readonly soloMencion?: boolean;
}

export function indexar(fichas: readonly Ficha[]): FichaIndexada[] {
  return fichas.map((ficha) => {
    const nombre = palabrasDe(ficha.nombre);
    return { ficha, nombre, todo: [...nombre, ...palabrasDe(ficha.descripcion)] };
  });
}

/** Colores que cambian con el género: «negra» encuentra «Negro». */
const COLORES = /^(negr|blanc|roj|amarill|morad|dorad|platead|rosad)[oa]$/;
/** Desde este largo basta el comienzo de la palabra («delinea» → «delineador»). */
const LARGO_PARA_COMIENZO = 5;

/** Formas en singular posibles: «labiales» → «labiale» o «labial»; «perfumes» → «perfume» o «perfum». */
function singulares(palabra: string): readonly string[] {
  if (palabra.length <= 3 || !palabra.endsWith('s')) return [palabra];
  const sinS = palabra.slice(0, -1);
  return palabra.length > 5 && palabra.endsWith('es') ? [sinS, palabra.slice(0, -2)] : [sinS];
}

const singular = (palabra: string): string => singulares(palabra)[0] ?? palabra;

function coincide(termino: string, palabra: string): boolean {
  if (termino === palabra) return true;
  const formas = singulares(palabra);
  if (singulares(termino).some((t) => t === palabra || formas.includes(t)) || formas.includes(termino)) return true;
  const buscada = singular(termino);
  if (COLORES.test(buscada) && COLORES.test(singular(palabra))) {
    return buscada.slice(0, -1) === singular(palabra).slice(0, -1);
  }
  return buscada.length >= LARGO_PARA_COMIENZO && !/\d/.test(buscada) && palabra.startsWith(buscada);
}

export function contiene(terminos: readonly string[], palabras: readonly string[]): boolean {
  return terminos.every((termino) => palabras.some((palabra) => coincide(termino, palabra)));
}

/** ¿Se diferencian en una sola letra (cambiada, de más o de menos)? «lavial» y «labial». */
function difierenEnUnaLetra(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && a[inicio] === b[inicio]) inicio++;
  const restoA = a.slice(inicio);
  const restoB = b.slice(inicio);
  return restoA.slice(1) === restoB.slice(1) || restoA.slice(1) === restoB || restoA === restoB.slice(1);
}

/** Corrige un error de una letra en palabras largas con palabras que sí están en los nombres. */
function corregir(terminos: readonly string[], indice: readonly FichaIndexada[]): readonly string[] | null {
  const vocabulario = new Set(indice.flatMap((f) => f.nombre));
  let cambios = 0;
  const corregidos = terminos.map((termino) => {
    const buscada = singular(termino);
    if (buscada.length < 5 || /\d/.test(buscada)) return termino;
    const lista = [...vocabulario];
    if (lista.some((p) => coincide(termino, p))) return termino;
    const parecida = lista.find((p) => p.length >= 5 && difierenEnUnaLetra(buscada, singular(p)));
    if (parecida === undefined) return termino;
    cambios++;
    return parecida;
  });
  return cambios > 0 ? corregidos : null;
}

function cumpleFiltros({ ficha }: FichaIndexada, pregunta: Pregunta): boolean {
  if (pregunta.marcas.length > 0 && !pregunta.marcas.some((m) => m.id === ficha.marcaId)) return false;
  if (pregunta.precio === null) return true;
  return ficha.precio !== null && cumplePrecio(ficha.precio, pregunta.precio);
}

/** Primero los que llevan lo buscado en el nombre y, entre ellos, los nombres más cortos. */
function ordenar(fichas: readonly FichaIndexada[], terminos: readonly string[]): Ficha[] {
  const puntaje = (f: FichaIndexada) => (contiene(terminos, f.nombre) ? 0 : 1000) + Math.min(f.nombre.length, 999);
  return fichas
    .map((f, posicion) => ({ f, posicion, puntos: puntaje(f) }))
    .sort((a, b) => a.puntos - b.puntos || a.posicion - b.posicion)
    .map(({ f }) => f.ficha);
}

const NADA: ResultadoBusqueda = { fichas: [], exacta: true };

/**
 * Busca las fichas de una pregunta. Un código se busca exacto. Con palabras deben estar todas; si no
 * hay ninguna, propone parecidos: con una letra corregida o con la primera palabra en el nombre
 * («labial fucsia» → otros labiales). «iPhone rosado» no propone nada rosado (CA-33).
 */
export function buscarFichas(indice: readonly FichaIndexada[], pregunta: Pregunta): ResultadoBusqueda {
  const resultado = buscarPorPalabras(indice, pregunta);
  if (pregunta.precio === null && !pregunta.masBaratos) return resultado;
  // Al hablar de precios, primero lo de menor precio.
  const centavos = (f: Ficha) => f.precio?.centavos ?? Number.MAX_SAFE_INTEGER;
  return { ...resultado, fichas: [...resultado.fichas].sort((a, b) => centavos(a) - centavos(b)) };
}

function buscarPorPalabras(indice: readonly FichaIndexada[], pregunta: Pregunta): ResultadoBusqueda {
  const posibles = indice.filter((f) => cumpleFiltros(f, pregunta));
  if (pregunta.codigo !== null) {
    const conCodigo = posibles.filter((f) => f.ficha.codigo === pregunta.codigo).map((f) => f.ficha);
    if (conCodigo.length > 0 || pregunta.codigoExplicito) return { fichas: conCodigo, exacta: true };
  }
  const { terminos } = pregunta;
  const [primero] = terminos;
  if (primero === undefined) return { fichas: posibles.map((f) => f.ficha), exacta: true };

  const completas = posibles.filter((f) => contiene(terminos, f.todo));
  if (completas.length > 0) {
    const soloMencion = !completas.some((f) => contiene([primero], f.nombre));
    return { fichas: ordenar(completas, terminos), exacta: true, soloMencion };
  }

  const corregidos = corregir(terminos, posibles);
  if (corregidos !== null) {
    const parecidas = posibles.filter((f) => contiene(corregidos, f.todo));
    if (parecidas.length > 0) return { fichas: ordenar(parecidas, corregidos), exacta: false };
  }
  if (terminos.length === 1) return NADA;
  const delPrimero = posibles.filter((f) => contiene([primero], f.nombre));
  return delPrimero.length > 0 ? { fichas: ordenar(delPrimero, [primero]), exacta: false } : NADA;
}
