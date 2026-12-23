import { CodigoEncargo, ZonaCodigo } from './codigo-encargo';
import { botonesDePagina, fotoPropiaDe, paginaDeFoto, recorteDe } from './pedir-revista';

/**
 * Portada viva (D-188): las ofertas de la revista que se destacan en Inicio. Salen de los códigos
 * guardados en el celular (nunca se inventan) y cambian cada día. TypeScript puro (RNF-14).
 */
export interface OfertaPortada {
  /** `<catálogo>:<botón>`: único en Inicio. */
  readonly id: string;
  readonly catalogoId: string;
  readonly marca: string;
  /** Página donde se pide; el toque abre la revista ahí. */
  readonly pagina: number;
  /** Página de la que sale la foto (casi siempre la misma, D-169). */
  readonly paginaFoto: number;
  readonly nombre: string;
  /** El código del que se muestran precio normal y de oferta. */
  readonly codigo: CodigoEncargo;
  readonly recorte: ZonaCodigo;
  /** D-187: la foto que subió el Vendedor. */
  readonly foto: string | null;
  readonly porcentaje: number;
}

/** DEC-140: marcas de ropa interior; en la portada grande solo va la tapa de su revista. */
const MARCAS_SOLO_TAPA: readonly string[] = ['leonisa'];

/** Si las ofertas de la marca pueden ocupar la portada grande (en la fila de ofertas salen siempre). */
export function anunciaEnPortada(marca: string): boolean {
  return !MARCAS_SOLO_TAPA.includes(marca.trim().toLowerCase());
}

/** Entre cuántas de las mejores ofertas de cada revista se elige cada día. */
const CANDIDATAS_POR_CATALOGO = 24;
/** Cuántas se avanza de un día al siguiente. */
const PASO_DIARIO = 5;

function candidatasDe(codigos: readonly CodigoEncargo[]): OfertaPortada[] {
  const porPagina = new Map<number, CodigoEncargo[]>();
  for (const codigo of codigos) {
    const lista = porPagina.get(codigo.pagina);
    if (lista) lista.push(codigo);
    else porPagina.set(codigo.pagina, [codigo]);
  }
  const ofertas: OfertaPortada[] = [];
  for (const [pagina, dePagina] of porPagina) {
    let mejor: OfertaPortada | null = null;
    for (const boton of botonesDePagina(dePagina, pagina)) {
      const [codigo] = boton.opciones;
      const porcentaje = codigo?.precioNormal?.porcentajeDeDescuento(codigo.precio) ?? null;
      if (!codigo || porcentaje === null || (mejor && mejor.porcentaje >= porcentaje)) continue;
      // El precio de un 2x1 o de un SET depende de lo que se elija: no se anuncia uno solo.
      if (boton.opciones.some((o) => o.dosPorUno || o.combinacion !== null || !o.precio.igualA(codigo.precio))) continue;
      const foto = fotoPropiaDe(boton);
      if (foto === null && !boton.opciones.some((o) => o.recorte || o.fotoEn)) continue;
      mejor = {
        id: `${codigo.catalogoId}:${boton.id}`,
        catalogoId: codigo.catalogoId,
        marca: codigo.marcaNombre,
        pagina,
        paginaFoto: paginaDeFoto(boton),
        nombre: boton.nombre,
        codigo,
        recorte: recorteDe(boton),
        foto,
        porcentaje,
      };
    }
    if (mejor) ofertas.push(mejor);
  }
  return ofertas
    .sort((a, b) => b.porcentaje - a.porcentaje || a.pagina - b.pagina)
    .slice(0, CANDIDATAS_POR_CATALOGO);
}

/**
 * Las ofertas de hoy: una por página, de mayor descuento, alternando las revistas en el orden de
 * `catalogos`. Con otro `dia` (número entero) empieza en otra oferta. `usadas`: las que ya salen en otro sitio.
 */
export function ofertasDelDia(
  codigos: readonly CodigoEncargo[],
  catalogos: readonly string[],
  dia: number,
  maximo: number,
  usadas: ReadonlySet<string> = new Set(),
): OfertaPortada[] {
  const listas = catalogos.map((id) => {
    const lista = candidatasDe(codigos.filter((c) => c.catalogoId === id));
    const inicio = lista.length === 0 ? 0 : (Math.abs(Math.trunc(dia)) * PASO_DIARIO) % lista.length;
    return [...lista.slice(inicio), ...lista.slice(0, inicio)].filter((o) => !usadas.has(o.id));
  });
  const elegidas: OfertaPortada[] = [];
  const mayor = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < mayor && elegidas.length < maximo; i++) {
    for (const lista of listas) {
      const oferta = lista[i];
      if (oferta && elegidas.length < maximo) elegidas.push(oferta);
    }
  }
  return elegidas;
}
