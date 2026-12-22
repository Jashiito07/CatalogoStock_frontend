import { AVISO_POR_ENCARGO } from '../../catalogos/dominio/codigo-encargo';
import { precioEnTexto } from '../../productos/dominio/producto';
import { contiene, ResultadoBusqueda } from './busqueda';
import { Ficha } from './ficha';
import { Guia } from './guias';
import { distanciaAlPrecio, PrecioPedido, precioPedidoEnTexto } from './precio-pedido';
import { Aspecto, palabrasDe, Pregunta } from './pregunta';

/** Botones que acompañan una respuesta. */
export type AccionChat = 'VENDEDOR' | 'CATALOGOS' | 'PEDIDOS' | 'CARRITO' | 'GUARDADOS' | 'CUENTA' | 'FIDELIDAD';

/** Una o varias fichas iguales salvo su tono, color o talla. */
export interface TarjetaChat {
  readonly ficha: Ficha;
  readonly titulo: string;
  /** Cuántos tonos, colores o tallas agrupa. */
  readonly opciones: number;
}

export interface Respuesta {
  readonly parrafos: readonly string[];
  readonly tarjetas: readonly TarjetaChat[];
  readonly acciones: readonly AccionChat[];
  /** El único producto del que habla: «¿y cuánto cuesta?» se entiende sobre él. */
  readonly sobre: Ficha | null;
}

/** Tarjetas por respuesta. */
export const MAXIMO_TARJETAS = 5;

const PRECIO_REFERENCIAL = 'El precio final se confirma al enviar el pedido.';
const SIN_GARANTIA =
  'No puedo reservar productos ni asegurar que sigan disponibles más adelante: eso lo confirma tu vendedor.';
const CONSULTA_AL_VENDEDOR = 'Prefiero no darte un dato equivocado: consúltalo con tu vendedor.';

function respuesta(parrafos: readonly string[], extra: Partial<Respuesta> = {}): Respuesta {
  return { parrafos: parrafos.filter((p) => p !== ''), tarjetas: [], acciones: [], sobre: null, ...extra };
}

/** Pasos para usar la app (D-180). */
export const responderGuia = ({ parrafos, acciones }: Guia): Respuesta => respuesta(parrafos, { acciones });

export const RESPUESTA_AYUDA = respuesta([
  'Te respondo con los datos del catálogo y del inventario guardados en tu celular, también sin internet.',
  'Prueba con «¿Cuánto cuesta el labial mate?», «¿Qué hay de Yanbal en stock?», «Perfumes hasta $50» o el código de un catálogo.',
  'También te guío para hacer un pedido, pagar, pedir por encargo, cancelar o cambiar tu clave.',
]);
/** D-182: saluda con el primer nombre del Cliente. */
export function respuestaSaludo(nombre: string | null): Respuesta {
  const primero = nombre?.trim().split(/\s+/)[0] ?? '';
  return respuesta([
    `¡Hola${primero === '' ? '' : `, ${primero}`}! ¿Qué producto buscas? Dime su nombre, la marca o el código.`,
  ]);
}
/** Recomendar está fuera del alcance: se invita a buscar por un dato concreto. */
export const RESPUESTA_RECOMENDACION = respuesta([
  'No doy opiniones ni recomendaciones: solo te muestro los datos del catálogo.',
  'Dime qué tipo de producto buscas, la marca o hasta cuánto quieres gastar. Por ejemplo: «Aretes hasta $20».',
]);
export const RESPUESTA_GRACIAS = respuesta(['¡Con gusto! Si necesitas otro producto, pregúntame.']);
/** RN-14, CA-33. */
export const RESPUESTA_PAGO_O_PEDIDO = respuesta(
  [
    'No puedo confirmar pagos ni pedidos: eso lo hace tu vendedor.',
    'En «Mis pedidos» ves el estado de cada pedido y de su pago.',
  ],
  { acciones: ['PEDIDOS', 'VENDEDOR'] },
);
/** RF-BOT-03, RN-15: todavía no se descargó nada. */
export const RESPUESTA_SIN_CATALOGO = respuesta(
  [
    'Todavía no hay un catálogo guardado en este celular, así que no tengo datos para responderte.',
    'Conéctate a internet para descargarlo o consulta con tu vendedor.',
  ],
  { acciones: ['VENDEDOR'] },
);
/** RF-BOT-03: no se pudieron leer los datos. */
export const RESPUESTA_CON_ERROR = respuesta(
  ['No pude leer los datos guardados. Inténtalo de nuevo o consulta con tu vendedor.'],
  { acciones: ['VENDEDOR'] },
);

function sinDatos(pregunta: Pregunta): Respuesta {
  const marca = pregunta.marcas.map((m) => m.nombre).join(' y ');
  const buscado =
    pregunta.codigo !== null && pregunta.codigoExplicito ? `el código ${pregunta.codigo}` : `«${pregunta.terminos.join(' ')}»`;
  const que = pregunta.terminos.length > 0 || pregunta.codigo !== null ? buscado : 'productos';
  const precio = pregunta.precio === null ? '' : ` ${precioPedidoEnTexto(pregunta.precio)}`;
  return respuesta(
    [
      `No encontré ${que}${precio}${marca ? ` de ${marca}` : ''} en los datos guardados en tu celular.`,
      CONSULTA_AL_VENDEDOR,
    ],
    { acciones: ['VENDEDOR', 'CATALOGOS'] },
  );
}

/** «Camiseta · Vino · Talla XL» → «Camiseta»; «Labial Mate – Vino» → «Labial Mate» (D-108, D-171). */
function nombreBase(nombre: string): string {
  return nombre.split(/ [·–] /)[0] ?? nombre;
}

/** Junta los tonos, colores y tallas del mismo producto (mismo catálogo, nombre y precio). */
export function agrupar(fichas: readonly Ficha[]): TarjetaChat[] {
  const grupos = new Map<string, Ficha[]>();
  for (const ficha of fichas) {
    const clave =
      ficha.origen === 'ENCARGO'
        ? [ficha.catalogoId, nombreBase(ficha.nombre), ficha.precio?.aTexto()].join('|')
        : `${ficha.origen}|${ficha.clave}`;
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(ficha);
    else grupos.set(clave, [ficha]);
  }
  return [...grupos.values()].map((grupo) => {
    const ficha = grupo[0] as Ficha;
    return { ficha, titulo: grupo.length > 1 ? nombreBase(ficha.nombre) : ficha.nombre, opciones: grupo.length };
  });
}

function textoPrecio(ficha: Ficha, titulo: string): string {
  if (ficha.precio === null) return `No tengo un precio vigente de «${titulo}», porque ahora no está disponible.`;
  const descuento = ficha.precioNormal?.porcentajeDeDescuento(ficha.precio) ?? null;
  const normal = ficha.precioNormal === null ? '' : ` (precio normal ${precioEnTexto(ficha.precioNormal)}${descuento === null ? '' : `, ${descuento} % de descuento`})`;
  const fuente = ficha.origen === 'ENCARGO' ? `, según el catálogo ${ficha.catalogoNombre}` : '';
  return [`«${titulo}» cuesta ${precioEnTexto(ficha.precio)}${normal}${fuente}.`, ficha.nota ?? '', PRECIO_REFERENCIAL]
    .filter((p) => p !== '')
    .join(' ');
}

function textoDisponibilidad(ficha: Ficha, titulo: string): string {
  switch (ficha.origen) {
    case 'STOCK':
      return `«${titulo}» está en stock, para entrega inmediata, según los últimos datos guardados.`;
    case 'ENCARGO':
      return `«${titulo}» no lo tengo en stock: se pide por encargo. ${AVISO_POR_ENCARGO.replace('Por encargo: t', 'T')}`;
    case 'NO_DISPONIBLE':
      return `«${titulo}»: ${ficha.estado ?? 'No disponible por ahora.'}`;
  }
}

const SIN_DESCRIPCION = 'El catálogo no tiene una descripción de este producto.';

function textoDescripcion(ficha: Ficha): string {
  return ficha.descripcion.trim() === ''
    ? SIN_DESCRIPCION
    : `Esto dice el catálogo: ${ficha.descripcion.trim()}`;
}

function textoReposicion(ficha: Ficha, titulo: string): string {
  if (ficha.origen !== 'ENCARGO') return textoDisponibilidad(ficha, titulo);
  return `No tengo una fecha de llegada para «${titulo}»: se pide por encargo y la confirma tu vendedor.`;
}

/** Responde sobre un solo producto (RF-ASI-01, CA-30): repite sus datos, sin agregar nada. */
function describir({ ficha, titulo, opciones }: TarjetaChat, aspectos: readonly Aspecto[]): Respuesta {
  const pedidos = aspectos.length > 0 ? aspectos : (['PRECIO', 'DISPONIBILIDAD', 'DESCRIPCION'] as const);
  const parrafos = pedidos.map((aspecto) => {
    switch (aspecto) {
      case 'PRECIO':
        return textoPrecio(ficha, titulo);
      case 'DISPONIBILIDAD':
        return textoDisponibilidad(ficha, titulo);
      case 'MARCA':
        return `«${titulo}» es de ${ficha.marcaNombre}.`;
      case 'DESCRIPCION':
        return textoDescripcion(ficha);
      case 'REPOSICION':
        return textoReposicion(ficha, titulo);
    }
  }).filter((p) => aspectos.length > 0 || p !== SIN_DESCRIPCION);
  if (opciones > 1) parrafos.push(`Hay ${opciones} opciones de tono, color o talla: míralas en la revista.`);
  const dudoso =
    (pedidos.includes('REPOSICION') && ficha.origen !== 'STOCK') ||
    (aspectos.includes('DESCRIPCION') && ficha.descripcion.trim() === '') ||
    ficha.origen === 'NO_DISPONIBLE';
  return respuesta([...new Set(parrafos)], {
    tarjetas: [{ ficha, titulo, opciones }],
    acciones: dudoso ? ['VENDEDOR'] : [],
    sobre: { ...ficha, nombre: titulo },
  });
}

function conGarantia(base: Respuesta, pregunta: Pregunta): Respuesta {
  if (!pregunta.pideGarantia) return base;
  const acciones = base.acciones.includes('VENDEDOR') ? base.acciones : (['VENDEDOR', ...base.acciones] as const);
  return { ...base, parrafos: [...base.parrafos, SIN_GARANTIA], acciones };
}

/** Respuesta a una pregunta sobre un producto ya elegido (botón «Preguntar» de su ficha). */
export function responderSobre(ficha: Ficha, pregunta: Pregunta): Respuesta {
  const datos = palabrasDe(`${ficha.nombre} ${ficha.descripcion} ${ficha.marcaNombre} ${ficha.codigo ?? ''}`);
  const otraMarca = pregunta.marcas.some((m) => m.id !== ficha.marcaId);
  if (otraMarca || !contiene(pregunta.terminos, datos)) {
    // RN-15: el catálogo no lo dice; se muestra lo que sí dice y se recomienda al vendedor.
    return conGarantia(
      respuesta(
        [
          `No tengo ese dato de «${ficha.nombre}».`,
          textoDescripcion(ficha),
          'Consúltalo con tu vendedor. Si preguntas por otro producto, toca «Otro producto».',
        ],
        { acciones: ['VENDEDOR'], sobre: ficha },
      ),
      pregunta,
    );
  }
  return conGarantia({ ...describir({ ficha, titulo: ficha.nombre, opciones: 1 }, pregunta.aspectos), tarjetas: [] }, pregunta);
}

const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Arma la respuesta con lo encontrado (RF-BOT-01). CA-31: al preguntar por el stock, o solo por una
 * marca, se listan únicamente los productos en stock.
 */
export function responderBusqueda(
  resultado: ResultadoBusqueda,
  pregunta: Pregunta,
  fueraDePrecio: readonly Ficha[] = [],
): Respuesta {
  const deStock = resultado.fichas.filter((f) => f.origen === 'STOCK');
  const deEncargo = resultado.fichas.filter((f) => f.origen === 'ENCARGO');
  const agotadas = resultado.fichas.filter((f) => f.origen === 'NO_DISPONIBLE');
  if (pregunta.precio !== null && deStock.length === 0 && fueraDePrecio.length > 0) {
    return conGarantia(ofrecerCercanos(fueraDePrecio, deEncargo, pregunta, pregunta.precio), pregunta);
  }
  if (resultado.fichas.length === 0) return conGarantia(sinDatos(pregunta), pregunta);

  const sinProducto = pregunta.terminos.length === 0 && pregunta.codigo === null;
  if (sinProducto && pregunta.precio === null && !pregunta.masBaratos) return conGarantia(listarStock(deStock, deEncargo, pregunta), pregunta);

  const faltaEnStock = pregunta.soloStock && deStock.length === 0;
  const elegidas = pregunta.soloStock && deStock.length > 0 ? deStock : [...agotadas, ...deStock, ...deEncargo];
  const tarjetas = agrupar(elegidas);
  const [primera] = tarjetas;
  if (primera !== undefined && tarjetas.length === 1 && resultado.exacta && !resultado.soloMencion) {
    return conGarantia(describir(primera, pregunta.aspectos), pregunta);
  }

  const partes = [
    ...(agotadas.length > 0 ? [`${agotadas.length} sin stock por ahora`] : []),
    ...(deStock.length > 0 ? [`${deStock.length} en stock`] : []),
    ...(pregunta.soloStock && deStock.length > 0
      ? []
      : [tarjetas.filter((t) => t.ficha.origen === 'ENCARGO').length].filter((n) => n > 0).map((n) => `${n} por encargo`)),
  ].join(', ');
  // Se repite el precio entendido: «perfumes de $50» se busca como «hasta $50».
  const conPrecio = pregunta.precio === null ? '' : ` ${precioPedidoEnTexto(pregunta.precio)}`;
  const inicio = !resultado.exacta
    ? `No encontré exactamente eso. Lo más parecido: ${partes}.`
    : resultado.soloMencion
      ? `Estos lo mencionan en su descripción${conPrecio && `, ${conPrecio.trim()}`}: ${partes}.`
      : faltaEnStock
      ? `No lo tengo en stock. Esto es lo que encontré: ${partes}.`
      : `Encontré ${cuenta(tarjetas.length, 'producto', 'productos')}${conPrecio}: ${partes}.`;
  return conGarantia(
    respuesta(
      [
        inicio,
        pregunta.masBaratos && deStock.length > 0 && deEncargo.length > 0
          ? 'Van primero los que hay en stock, del más barato al más caro.'
          : '',
        tarjetas.length > MAXIMO_TARJETAS
          ? `Te muestro ${MAXIMO_TARJETAS}. Agrega la marca, el color o la talla para afinar.`
          : '',
        deEncargo.length > 0 && elegidas !== deStock ? AVISO_POR_ENCARGO : '',
      ],
      {
        tarjetas: tarjetas.slice(0, MAXIMO_TARJETAS),
        acciones: resultado.exacta && agotadas.length === 0 ? [] : ['VENDEDOR'],
      },
    ),
    pregunta,
  );
}

/** Tarjetas que se muestran cuando ninguna cumple el precio. */
const MAXIMO_CERCANAS = 3;

/**
 * Nada en stock a ese precio: se dice y se muestra primero lo que sí hay en stock, desde el más cercano.
 * Si tampoco hay en stock a otro precio, se ofrece lo más cercano por encargo.
 */
function ofrecerCercanos(
  fueraDePrecio: readonly Ficha[],
  deEncargo: readonly Ficha[],
  pregunta: Pregunta,
  precio: PrecioPedido,
): Respuesta {
  const distancia = (f: Ficha) => (f.precio === null ? Number.MAX_SAFE_INTEGER : distanciaAlPrecio(f.precio, precio));
  const enStock = fueraDePrecio.some((f) => f.origen === 'STOCK');
  const cercanos = agrupar([...fueraDePrecio].sort((a, b) => distancia(a) - distancia(b))).slice(0, MAXIMO_CERCANAS);
  const [primero] = cercanos;
  const encargos = pregunta.soloStock ? [] : agrupar(deEncargo);
  const pedido = precioPedidoEnTexto(precio);
  return respuesta(
    [
      `${enStock ? 'En stock no tengo' : 'No encontré'} ${pregunta.terminos.length > 0 ? `«${pregunta.terminos.join(' ')}»` : 'productos'} ${pedido}.`,
      primero?.ficha.precio
        ? `Lo más cercano ${enStock ? 'en stock' : 'por encargo'} es «${primero.titulo}», a ${precioEnTexto(primero.ficha.precio)}.`
        : '',
      encargos.length > 0
        ? `Por encargo hay ${cuenta(encargos.length, 'producto', 'productos')} ${pedido}. ${AVISO_POR_ENCARGO.replace('Por encargo: t', 'T')}`
        : '',
    ],
    { tarjetas: [...cercanos, ...encargos.slice(0, MAXIMO_TARJETAS - cercanos.length)] },
  );
}

function listarStock(deStock: readonly Ficha[], deEncargo: readonly Ficha[], pregunta: Pregunta): Respuesta {
  const marca = pregunta.marcas.map((m) => m.nombre).join(' y ');
  const de = marca ? ` de ${marca}` : '';
  const tambien = deEncargo.length > 0 ? `En los catálogos${de} hay más productos por encargo.` : '';
  const acciones: AccionChat[] = deEncargo.length > 0 ? ['CATALOGOS'] : [];
  if (deStock.length === 0) {
    return respuesta([`Ahora no tengo productos${de} en stock.`, tambien], { acciones: ['VENDEDOR', ...acciones] });
  }
  const masDeLasQueSeVen = deStock.length > MAXIMO_TARJETAS;
  return respuesta(
    [
      `${marca ? `De ${marca} hay` : 'Hay'} ${cuenta(deStock.length, 'producto', 'productos')} en stock` +
        (masDeLasQueSeVen ? `. Te muestro ${MAXIMO_TARJETAS}; el resto está en Explorar.` : ':'),
      tambien,
    ],
    { tarjetas: agrupar(deStock).slice(0, MAXIMO_TARJETAS), acciones },
  );
}
