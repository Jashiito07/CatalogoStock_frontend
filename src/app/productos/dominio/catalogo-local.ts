import { imagenPrincipal, Producto } from './producto';

/**
 * Catálogo sin conexión (F4: RF-SIN-01, RF-SIN-05, RF-CAT-01, CA-10 a CA-12; D-79 a D-81).
 * TypeScript puro (RNF-14).
 */

/** Tamaño de página al descargar el catálogo completo (máximo del contrato). */
export const TAMANIO_DESCARGA = 100;

/** Tope de páginas por descarga: evita un bucle si el servidor informa un total incoherente. */
export const PAGINAS_MAXIMAS_DESCARGA = 100;

/**
 * Clave de búsqueda sin tildes, en minúsculas y con espacios unidos: la misma regla del
 * servidor (`claveDeBusqueda`), para que la búsqueda local dé los mismos resultados (RF-CAT-03).
 */
export function claveDeBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto sobre el que se busca un producto: nombre y descripción. */
export function textoBuscable(producto: Pick<Producto, 'nombre' | 'descripcion'>): string {
  return claveDeBusqueda(`${producto.nombre} ${producto.descripcion}`);
}

/** URLs de las fotos de la imagen principal de cada producto (las únicas que se muestran). */
export function fotosPrincipales(productos: readonly Producto[]): {
  readonly miniaturas: readonly string[];
  readonly detalles: readonly string[];
} {
  const miniaturas = new Set<string>();
  const detalles = new Set<string>();
  for (const producto of productos) {
    const imagen = imagenPrincipal(producto);
    if (imagen === null) continue;
    miniaturas.add(imagen.urlMiniatura ?? imagen.url);
    detalles.add(imagen.url);
  }
  return { miniaturas: [...miniaturas], detalles: [...detalles] };
}

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;
const DIA_MS = 24 * HORA_MS;

/** «Actualizado hace 5 min» (D-81); `null` si nunca se descargó. */
export function textoActualizado(fechaIso: string | null, ahora: Date = new Date()): string | null {
  if (fechaIso === null) return null;
  const instante = Date.parse(fechaIso);
  if (Number.isNaN(instante)) return null;
  const transcurrido = Math.max(0, ahora.getTime() - instante);
  if (transcurrido < MINUTO_MS) return 'Actualizado hace un momento';
  if (transcurrido < HORA_MS) {
    const minutos = Math.floor(transcurrido / MINUTO_MS);
    return `Actualizado hace ${minutos} min`;
  }
  if (transcurrido < DIA_MS) {
    const horas = Math.floor(transcurrido / HORA_MS);
    return `Actualizado hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  }
  const dias = Math.floor(transcurrido / DIA_MS);
  return `Actualizado hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

/**
 * Nombre de archivo seguro de una foto del servidor (`<uuid>.jpg` o `<uuid>-m.jpg`, D-62).
 * Cualquier otra URL se rechaza: nunca se escribe fuera de la carpeta de fotos.
 */
export function nombreArchivoFoto(url: string): string | null {
  const nombre = url.split('?')[0]?.split('/').pop() ?? '';
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-m)?\.(jpg|png|webp)$/i.test(nombre)
    ? nombre
    : null;
}
