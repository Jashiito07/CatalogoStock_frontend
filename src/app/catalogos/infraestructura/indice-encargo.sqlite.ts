import { BaseDatosLocal, SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { ClaveCodigo, IndiceEncargoLocal, MarcaConIndice } from '../aplicacion/puertos/indice-encargo.puerto';
import { CodigoEncargo, esZonaCodigo, ZonaCodigo } from '../dominio/codigo-encargo';

/** Fila de la tabla local `codigos_encargo` (migraciones 006 y 008). */
interface FilaCodigoEncargo {
  readonly catalogo_id: string;
  readonly catalogo_nombre: string;
  readonly marca_id: string;
  readonly marca_nombre: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly precio: string;
  readonly precio_normal: string | null;
  readonly pagina: number;
  readonly dos_por_uno: number;
  readonly grupo_combinacion: string | null;
  readonly parte_combinacion: number | null;
  readonly zona_x: number | null;
  readonly zona_y: number | null;
  readonly zona_ancho: number | null;
  readonly zona_alto: number | null;
}

const COLUMNAS =
  'catalogo_id, catalogo_nombre, marca_id, marca_nombre, codigo, nombre, precio, precio_normal, ' +
  'pagina, dos_por_uno, grupo_combinacion, parte_combinacion, zona_x, zona_y, zona_ancho, zona_alto';
const MARCADORES_FILA = '(' + Array.from({ length: 16 }, () => '?').join(', ') + ')';

/** Clave de `metadatos` con la fecha de la última descarga del índice. */
export const CLAVE_ACTUALIZADO = 'indice_encargo_actualizado_en';

/** Filas por sentencia al insertar (SQLite admite hasta 999 parámetros: 16 × 60 = 960). */
const FILAS_POR_SENTENCIA = 60;

function zonaDe(fila: FilaCodigoEncargo): ZonaCodigo | null {
  const zona = {
    x: Number(fila.zona_x),
    y: Number(fila.zona_y),
    ancho: Number(fila.zona_ancho),
    alto: Number(fila.zona_alto),
  };
  return fila.zona_x === null || !esZonaCodigo(zona) ? null : zona;
}

function aCodigo(fila: FilaCodigoEncargo): CodigoEncargo {
  const parte = Number(fila.parte_combinacion);
  return {
    catalogoId: fila.catalogo_id,
    catalogoNombre: fila.catalogo_nombre,
    marcaId: fila.marca_id,
    marcaNombre: fila.marca_nombre,
    codigo: fila.codigo,
    nombre: fila.nombre,
    precio: Dinero.desdeTexto(fila.precio),
    precioNormal: fila.precio_normal === null ? null : Dinero.desdeTexto(fila.precio_normal),
    pagina: Number(fila.pagina),
    dosPorUno: Number(fila.dos_por_uno) === 1,
    combinacion:
      fila.grupo_combinacion !== null && (parte === 1 || parte === 2)
        ? { grupo: fila.grupo_combinacion, parte }
        : null,
    zona: zonaDe(fila),
  };
}

function valores(c: CodigoEncargo): (string | number | null)[] {
  return [
    c.catalogoId,
    c.catalogoNombre,
    c.marcaId,
    c.marcaNombre,
    c.codigo,
    c.nombre,
    c.precio.aTexto(),
    c.precioNormal?.aTexto() ?? null,
    c.pagina,
    c.dosPorUno ? 1 : 0,
    c.combinacion?.grupo ?? null,
    c.combinacion?.parte ?? null,
    c.zona?.x ?? null,
    c.zona?.y ?? null,
    c.zona?.ancho ?? null,
    c.zona?.alto ?? null,
  ];
}

/** Índice por encargo en SQLite (F5b). En el navegador usa jeep-sqlite como el resto. */
export class IndiceEncargoSqlite implements IndiceEncargoLocal {
  constructor(private readonly baseDatos: BaseDatosLocal) {}

  async reemplazar(codigos: readonly CodigoEncargo[], actualizadoEn: string): Promise<void> {
    const sentencias: SentenciaSql[] = [{ sql: 'DELETE FROM codigos_encargo' }];
    for (let inicio = 0; inicio < codigos.length; inicio += FILAS_POR_SENTENCIA) {
      const lote = codigos.slice(inicio, inicio + FILAS_POR_SENTENCIA);
      sentencias.push({
        sql:
          `INSERT OR REPLACE INTO codigos_encargo (${COLUMNAS}) VALUES ` +
          lote.map(() => MARCADORES_FILA).join(', '),
        parametros: lote.flatMap(valores),
      });
    }
    sentencias.push({
      sql: 'INSERT OR REPLACE INTO metadatos (clave, valor) VALUES (?, ?)',
      parametros: [CLAVE_ACTUALIZADO, actualizadoEn],
    });
    await this.baseDatos.ejecutarTransaccion(sentencias);
  }

  async actualizadoEn(): Promise<string | null> {
    const [fila] = await this.baseDatos.consultar<{ valor: string }>(
      'SELECT valor FROM metadatos WHERE clave = ?',
      [CLAVE_ACTUALIZADO],
    );
    return fila?.valor ?? null;
  }

  async marcas(): Promise<MarcaConIndice[]> {
    const filas = await this.baseDatos.consultar<{ marca_id: string; marca_nombre: string }>(
      'SELECT marca_id, MIN(marca_nombre) AS marca_nombre FROM codigos_encargo ' +
        'GROUP BY marca_id ORDER BY MIN(marca_nombre) COLLATE NOCASE',
    );
    return filas.map((f) => ({ id: f.marca_id, nombre: f.marca_nombre }));
  }

  async buscar(marcaId: string, codigo: string): Promise<CodigoEncargo[]> {
    const filas = await this.baseDatos.consultar<FilaCodigoEncargo>(
      `SELECT ${COLUMNAS} FROM codigos_encargo WHERE marca_id = ? AND codigo = ? ORDER BY catalogo_nombre`,
      [marcaId, codigo],
    );
    return filas.map(aCodigo);
  }

  async delGrupo(catalogoId: string, grupo: string): Promise<CodigoEncargo[]> {
    const filas = await this.baseDatos.consultar<FilaCodigoEncargo>(
      `SELECT ${COLUMNAS} FROM codigos_encargo WHERE catalogo_id = ? AND grupo_combinacion = ? ` +
        'ORDER BY parte_combinacion, pagina, codigo',
      [catalogoId, grupo],
    );
    return filas.map(aCodigo);
  }

  async delCatalogo(catalogoId: string): Promise<CodigoEncargo[]> {
    const filas = await this.baseDatos.consultar<FilaCodigoEncargo>(
      `SELECT ${COLUMNAS} FROM codigos_encargo WHERE catalogo_id = ? ORDER BY pagina, codigo`,
      [catalogoId],
    );
    return filas.map(aCodigo);
  }

  async buscarClaves(claves: readonly ClaveCodigo[]): Promise<CodigoEncargo[]> {
    if (claves.length === 0) return [];
    const resultado: CodigoEncargo[] = [];
    for (let inicio = 0; inicio < claves.length; inicio += 400) {
      const lote = claves.slice(inicio, inicio + 400);
      const filas = await this.baseDatos.consultar<FilaCodigoEncargo>(
        `SELECT ${COLUMNAS} FROM codigos_encargo WHERE ` +
          lote.map(() => '(catalogo_id = ? AND codigo = ?)').join(' OR '),
        lote.flatMap((c) => [c.catalogoId, c.codigo]),
      );
      resultado.push(...filas.map(aCodigo));
    }
    return resultado;
  }
}
