import { BaseDatosLocal } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { RepositorioCatalogosDescargados } from '../aplicacion/puertos/repositorio-catalogos.puerto';
import { CatalogoDescargado } from '../dominio/catalogo';

/** Fila de la tabla local `catalogos_descargados` (migraciones 002 y 009). */
interface FilaCatalogoDescargado {
  readonly id: string;
  readonly nombre: string;
  readonly marca_nombre: string;
  readonly marca_color: string;
  readonly marca_texto_sobre_color: string;
  readonly tamanio_bytes: number;
  readonly creado_en: string;
  readonly ruta_local: string;
  readonly descargado_en: string;
  /** Migración 009: páginas de la revista guardadas; `NULL` si es solo el PDF. */
  readonly paginas: number | null;
}

function paginasDe(valor: unknown): number | null {
  const numero = Number(valor);
  return valor !== null && valor !== undefined && Number.isSafeInteger(numero) && numero > 0
    ? numero
    : null;
}

function aCatalogo(fila: FilaCatalogoDescargado): CatalogoDescargado {
  return {
    id: fila.id,
    nombre: fila.nombre,
    marca: {
      nombre: fila.marca_nombre,
      color: fila.marca_color,
      textoSobreColor: fila.marca_texto_sobre_color,
    },
    tamanioBytes: Number(fila.tamanio_bytes),
    creadoEn: fila.creado_en,
    rutaLocal: fila.ruta_local,
    descargadoEn: fila.descargado_en,
    paginas: paginasDe(fila.paginas),
  };
}

/**
 * Fichas de los catálogos descargados en SQLite (P-033, D-65). En Android usa el plugin
 * nativo y en el navegador jeep-sqlite (IndexedDB), como el resto de la base local.
 */
export class RepositorioCatalogosSqlite implements RepositorioCatalogosDescargados {
  constructor(private readonly baseDatos: BaseDatosLocal) {}

  async listar(): Promise<CatalogoDescargado[]> {
    const filas = await this.baseDatos.consultar<FilaCatalogoDescargado>(
      'SELECT id, nombre, marca_nombre, marca_color, marca_texto_sobre_color, tamanio_bytes, ' +
        'creado_en, ruta_local, descargado_en, paginas FROM catalogos_descargados ' +
        'ORDER BY marca_nombre COLLATE NOCASE, creado_en DESC',
    );
    return filas.map(aCatalogo);
  }

  async guardar(catalogo: CatalogoDescargado): Promise<void> {
    await this.baseDatos.ejecutar(
      'INSERT OR REPLACE INTO catalogos_descargados (id, nombre, marca_nombre, marca_color, ' +
        'marca_texto_sobre_color, tamanio_bytes, creado_en, ruta_local, descargado_en, paginas) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        catalogo.id,
        catalogo.nombre,
        catalogo.marca.nombre,
        catalogo.marca.color,
        catalogo.marca.textoSobreColor,
        catalogo.tamanioBytes,
        catalogo.creadoEn,
        catalogo.rutaLocal,
        catalogo.descargadoEn,
        catalogo.paginas,
      ],
    );
  }

  async borrar(id: string): Promise<void> {
    await this.baseDatos.ejecutar('DELETE FROM catalogos_descargados WHERE id = ?', [id]);
  }
}
