import { BaseDatosLocal, SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { CatalogoDescargado, CatalogoLocal } from '../aplicacion/puertos/catalogo-local.puerto';
import { claveDeBusqueda, textoBuscable } from '../dominio/catalogo-local';
import { ConsultaProductos, PaginaProductos } from '../dominio/consulta';
import { Marca } from '../dominio/marca';
import { esDisponibilidad, ImagenProducto, normalizarCodigo, Producto } from '../dominio/producto';

/** Clave en `metadatos` con la fecha de la última descarga (D-81). */
export const CLAVE_ACTUALIZADO_EN = 'catalogo_actualizado_en';

interface FilaMarca {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
  readonly color_acento: string | null;
  readonly texto_sobre_color: string;
  readonly texto_sobre_acento: string | null;
  readonly orden: number;
}

interface FilaProducto extends FilaMarcaDeProducto {
  readonly id: string;
  readonly codigo: string | null;
  readonly nombre: string;
  readonly precio: string;
  readonly descripcion: string;
  readonly disponibilidad: string;
  readonly imagenes: string;
}

interface FilaMarcaDeProducto {
  readonly marca_id: string;
  readonly marca_nombre: string;
  readonly marca_color: string;
  readonly marca_color_acento: string | null;
  readonly marca_texto_sobre_color: string;
  readonly marca_texto_sobre_acento: string | null;
}

const COLUMNAS_PRODUCTO =
  'p.id, p.codigo, p.nombre, p.precio, p.descripcion, p.disponibilidad, p.imagenes, ' +
  'm.id AS marca_id, m.nombre AS marca_nombre, m.color AS marca_color, ' +
  'm.color_acento AS marca_color_acento, m.texto_sobre_color AS marca_texto_sobre_color, ' +
  'm.texto_sobre_acento AS marca_texto_sobre_acento';

function aMarca(fila: FilaMarca): Marca {
  return {
    id: fila.id,
    nombre: fila.nombre,
    color: fila.color,
    colorAcento: fila.color_acento,
    textoSobreColor: fila.texto_sobre_color,
    textoSobreAcento: fila.texto_sobre_acento,
    activa: true,
    orden: Number(fila.orden),
  };
}

function leerImagenes(texto: string): readonly ImagenProducto[] {
  try {
    const valor: unknown = JSON.parse(texto);
    return Array.isArray(valor) ? (valor as ImagenProducto[]) : [];
  } catch {
    return [];
  }
}

function aProducto(fila: FilaProducto): Producto {
  return {
    id: fila.id,
    nombre: fila.nombre,
    marca: {
      id: fila.marca_id,
      nombre: fila.marca_nombre,
      color: fila.marca_color,
      colorAcento: fila.marca_color_acento,
      textoSobreColor: fila.marca_texto_sobre_color,
      textoSobreAcento: fila.marca_texto_sobre_acento,
    },
    precio: Dinero.desdeTexto(fila.precio),
    descripcion: fila.descripcion,
    disponibilidad: esDisponibilidad(fila.disponibilidad) ? fila.disponibilidad : 'DISPONIBLE',
    imagenes: leerImagenes(fila.imagenes),
    codigo: fila.codigo ?? null,
  };
}

/** Escapa `\`, `%` y `_` para usar el texto dentro de un `LIKE … ESCAPE '\'`. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (caracter) => `\\${caracter}`);
}

/**
 * Catálogo descargado en SQLite (migración 003). Solo guarda lo que el Cliente puede ver
 * (marcas activas y productos Disponibles, D-65); se reemplaza completo en cada descarga.
 */
export class CatalogoLocalSqlite implements CatalogoLocal {
  constructor(private readonly baseDatos: BaseDatosLocal) {}

  async reemplazar(catalogo: CatalogoDescargado): Promise<void> {
    const sentencias: SentenciaSql[] = [
      { sql: 'DELETE FROM productos_locales' },
      { sql: 'DELETE FROM marcas_locales' },
      ...catalogo.marcas.map(
        (marca): SentenciaSql => ({
          sql:
            'INSERT INTO marcas_locales (id, nombre, color, color_acento, texto_sobre_color, ' +
            'texto_sobre_acento, orden) VALUES (?, ?, ?, ?, ?, ?, ?)',
          parametros: [
            marca.id,
            marca.nombre,
            marca.color,
            marca.colorAcento,
            marca.textoSobreColor,
            marca.textoSobreAcento,
            marca.orden,
          ],
        }),
      ),
      ...catalogo.productos.map(
        (producto, posicion): SentenciaSql => ({
          sql:
            'INSERT OR REPLACE INTO productos_locales (id, posicion, nombre, busqueda, marca_id, ' +
            'precio, descripcion, disponibilidad, imagenes, codigo, codigo_busqueda) ' +
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          parametros: [
            producto.id,
            posicion,
            producto.nombre,
            textoBuscable(producto),
            producto.marca.id,
            producto.precio.aTexto(),
            producto.descripcion,
            producto.disponibilidad,
            JSON.stringify(
              producto.imagenes.map(({ id, url, urlMiniatura, orden, principal }) => ({
                id,
                url,
                urlMiniatura,
                orden,
                principal,
              })),
            ),
            producto.codigo ?? null,
            normalizarCodigo(producto.codigo) || null,
          ],
        }),
      ),
      {
        sql: 'INSERT OR REPLACE INTO metadatos (clave, valor) VALUES (?, ?)',
        parametros: [CLAVE_ACTUALIZADO_EN, catalogo.actualizadoEn],
      },
    ];
    await this.baseDatos.ejecutarTransaccion(sentencias);
  }

  async listarMarcas(): Promise<readonly Marca[]> {
    const filas = await this.baseDatos.consultar<FilaMarca>(
      'SELECT id, nombre, color, color_acento, texto_sobre_color, texto_sobre_acento, orden ' +
        'FROM marcas_locales ORDER BY orden, nombre COLLATE NOCASE',
    );
    return filas.map(aMarca);
  }

  async buscar(consulta: ConsultaProductos): Promise<PaginaProductos> {
    const condiciones: string[] = [];
    const parametros: (string | number)[] = [];
    if (consulta.marcaId) {
      condiciones.push('p.marca_id = ?');
      parametros.push(consulta.marcaId);
    }
    const clave = claveDeBusqueda(consulta.busqueda);
    if (clave) {
      condiciones.push("p.busqueda LIKE ? ESCAPE '\\'");
      parametros.push(`%${escaparLike(clave)}%`);
    }
    if (consulta.disponibilidad) {
      condiciones.push('p.disponibilidad = ?');
      parametros.push(consulta.disponibilidad);
    }
    const donde = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const desde = 'FROM productos_locales p JOIN marcas_locales m ON m.id = p.marca_id';
    const [conteo] = await this.baseDatos.consultar<{ total: number }>(
      `SELECT COUNT(*) AS total ${desde} ${donde}`,
      parametros,
    );
    const filas = await this.baseDatos.consultar<FilaProducto>(
      `SELECT ${COLUMNAS_PRODUCTO} ${desde} ${donde} ORDER BY p.posicion LIMIT ? OFFSET ?`,
      [...parametros, consulta.tamanio, (consulta.pagina - 1) * consulta.tamanio],
    );
    return {
      elementos: filas.map(aProducto),
      pagina: consulta.pagina,
      tamanio: consulta.tamanio,
      total: Number(conteo?.total ?? 0),
    };
  }

  async listarTodos(): Promise<readonly Producto[]> {
    const filas = await this.baseDatos.consultar<FilaProducto>(
      `SELECT ${COLUMNAS_PRODUCTO} FROM productos_locales p ` +
        'JOIN marcas_locales m ON m.id = p.marca_id ORDER BY p.posicion',
    );
    return filas.map(aProducto);
  }

  async buscarPorIds(ids: readonly string[]): Promise<readonly Producto[]> {
    if (ids.length === 0) return [];
    const marcadores = ids.map(() => '?').join(', ');
    const filas = await this.baseDatos.consultar<FilaProducto>(
      `SELECT ${COLUMNAS_PRODUCTO} FROM productos_locales p ` +
        `JOIN marcas_locales m ON m.id = p.marca_id WHERE p.id IN (${marcadores})`,
      ids,
    );
    return filas.map(aProducto);
  }

  async buscarPorCodigo(marcaId: string, codigo: string): Promise<Producto | null> {
    const clave = normalizarCodigo(codigo);
    if (clave === '') return null;
    const [fila] = await this.baseDatos.consultar<FilaProducto>(
      `SELECT ${COLUMNAS_PRODUCTO} FROM productos_locales p ` +
        'JOIN marcas_locales m ON m.id = p.marca_id WHERE p.marca_id = ? AND p.codigo_busqueda = ? LIMIT 1',
      [marcaId, clave],
    );
    return fila ? aProducto(fila) : null;
  }

  async actualizadoEn(): Promise<string | null> {
    const [fila] = await this.baseDatos.consultar<{ valor: string }>(
      'SELECT valor FROM metadatos WHERE clave = ?',
      [CLAVE_ACTUALIZADO_EN],
    );
    return fila?.valor ?? null;
  }
}
