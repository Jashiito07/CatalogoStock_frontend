// Compresión HTTP con `node:zlib`, sin dependencias. La usa el servidor que entrega la web y
// reenvía `/api/`. Solo comprime texto: las fotos, los PDF y las fuentes woff2 ya vienen
// comprimidos. Archivo idéntico en CatalogoStock_frontend y CatalogoStock_admin.
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

/** Por debajo de 1 KB la respuesta ya cabe en un paquete de red: comprimir no ayuda. */
export const MINIMO_BYTES = 1024;

const TIPOS_COMPRIMIBLES = new Set([
  'application/javascript',
  'application/json',
  'application/manifest+json',
  'application/wasm',
  'application/xml',
  'font/otf',
  'font/ttf',
  'image/svg+xml',
]);

/** `true` si el tipo es texto (o wasm y fuentes sin comprimir). */
export function esComprimible(tipoContenido) {
  const tipo = String(tipoContenido ?? '').split(';')[0].trim().toLowerCase();
  // Los eventos en vivo no se comprimen: quedarían retenidos en el compresor.
  if (tipo === 'text/event-stream') return false;
  return tipo.startsWith('text/') || TIPOS_COMPRIMIBLES.has(tipo);
}

/**
 * Codificación que acepta el visitante: `br` (la que menos pesa), `gzip` o `null`.
 * Respeta `q=0`, que significa «no me la envíes».
 */
export function elegirCodificacion(aceptadas) {
  const pesos = new Map();
  for (const parte of String(aceptadas ?? '').split(',')) {
    const [nombre, ...parametros] = parte.trim().toLowerCase().split(';');
    if (nombre === '') continue;
    const q = parametros.map((p) => p.trim()).find((p) => p.startsWith('q='));
    pesos.set(nombre.trim(), q === undefined ? 1 : Number(q.slice(2)) || 0);
  }
  const peso = (nombre) => pesos.get(nombre) ?? pesos.get('*') ?? 0;
  const br = peso('br');
  const gz = peso('gzip');
  if (br > 0 && br >= gz) return 'br';
  return gz > 0 ? 'gzip' : null;
}

/** Agrega `Accept-Encoding` a `Vary` sin perder lo que ya tenía. */
export function agregarVary(vary) {
  const actual = Array.isArray(vary) ? vary.join(', ') : String(vary ?? '');
  if (/(^|,)\s*(\*|accept-encoding)\s*(,|$)/iu.test(actual)) return actual;
  return actual === '' ? 'Accept-Encoding' : `${actual}, Accept-Encoding`;
}

/**
 * Comprime archivos del build y recuerda el resultado, así cada uno se comprime una sola vez
 * por arranque. La memoria queda limitada por el tamaño del build.
 */
export function crearCacheComprimidos() {
  const guardados = new Map();
  return function comprimirArchivo(ruta, info, codificacion) {
    const clave = `${codificacion}:${ruta}`;
    const version = `${info.size}:${info.mtimeMs}`;
    const previo = guardados.get(clave);
    if (previo?.version === version) return previo.contenido;
    const contenido = readFile(ruta).then((datos) =>
      codificacion === 'br'
        ? brotli(datos, {
            params: {
              [zlib.constants.BROTLI_PARAM_QUALITY]: 9,
              [zlib.constants.BROTLI_PARAM_SIZE_HINT]: datos.length,
            },
          })
        : gzip(datos, { level: 9 }),
    );
    guardados.set(clave, { version, contenido });
    // Un fallo no se recuerda: la próxima petición vuelve a intentarlo.
    contenido.catch(() => guardados.delete(clave));
    return contenido;
  };
}

/**
 * Compresor para una respuesta de la API, o `null` si debe pasar tal cual. Cambia `cabeceras`.
 * Son respuestas distintas cada vez, por eso usa un nivel rápido y no se guardan.
 */
export function compresorRespuesta({ metodo, estado, cabeceras, aceptadas }) {
  if (!esComprimible(cabeceras['content-type'])) return null;
  if (cabeceras['content-encoding'] || /no-transform/iu.test(cabeceras['cache-control'] ?? '')) return null;
  cabeceras.vary = agregarVary(cabeceras.vary);
  const sinCuerpo = metodo === 'HEAD' || estado === 204 || estado === 206 || estado === 304;
  const largo = cabeceras['content-length'];
  if (sinCuerpo || (largo !== undefined && Number(largo) < MINIMO_BYTES)) return null;
  const codificacion = elegirCodificacion(aceptadas);
  if (codificacion === null) return null;

  cabeceras['content-encoding'] = codificacion;
  delete cabeceras['content-length'];
  // La etiqueta fuerte promete bytes idénticos; comprimida solo es equivalente.
  if (cabeceras.etag && !cabeceras.etag.startsWith('W/')) cabeceras.etag = `W/${cabeceras.etag}`;
  return codificacion === 'br'
    ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
    : zlib.createGzip({ level: 6 });
}
