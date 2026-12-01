import { Mocked, vi } from 'vitest';

import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { ArchivosCatalogo } from '../aplicacion/puertos/archivos-catalogo.puerto';
import { RepositorioCatalogosDescargados } from '../aplicacion/puertos/repositorio-catalogos.puerto';
import { Catalogo, CatalogoDescargado } from '../dominio/catalogo';

export const ID_YANBAL = '0b5b6f0e-1111-4c4c-9a9a-000000000001';
export const ID_LEONISA = '0b5b6f0e-2222-4c4c-9a9a-000000000002';
export const ID_ARCHIVADO = '0b5b6f0e-3333-4c4c-9a9a-000000000003';

/** Catálogo tal como lo entrega `GET /catalogos`. */
export function catalogo(
  id: string,
  nombre: string,
  opciones: { marca?: 'yanbal' | 'leonisa'; tamanioBytes?: number; estado?: Catalogo['estado'] } = {},
): Catalogo {
  const { marca = 'yanbal', tamanioBytes = 12 * 1024 * 1024, estado = 'VIGENTE' } = opciones;
  return {
    id,
    nombre,
    marca:
      marca === 'yanbal'
        ? { id: 'm-yanbal', nombre: 'Yanbal', color: '#FC5823', textoSobreColor: '#1E293B' }
        : { id: 'm-leonisa', nombre: 'Leonisa', color: '#222221', textoSobreColor: '#FFFFFF' },
    tamanioBytes,
    estado,
    urlArchivo: `/api/v1/catalogos/${id}/archivo`,
    creadoEn: '2026-12-01T10:00:00.000Z',
  };
}

export const CAMPANIA_YANBAL = catalogo(ID_YANBAL, 'Campaña 12 · 2026');
export const CAMPANIA_LEONISA = catalogo(ID_LEONISA, 'Campaña 13 · 2026', {
  marca: 'leonisa',
  tamanioBytes: 3 * 1024 * 1024,
});

/** Ficha local de un catálogo descargado. */
export function descargado(c: Catalogo): CatalogoDescargado {
  return {
    id: c.id,
    nombre: c.nombre,
    marca: { nombre: c.marca.nombre, color: c.marca.color, textoSobreColor: c.marca.textoSobreColor },
    tamanioBytes: c.tamanioBytes,
    creadoEn: c.creadoEn,
    rutaLocal: `catalogos/${c.id}.pdf`,
    descargadoEn: '2026-12-01T12:00:00.000Z',
  };
}

export function crearApiCatalogosFalsa(
  catalogos: readonly Catalogo[] = [CAMPANIA_YANBAL, CAMPANIA_LEONISA],
): Mocked<ApiCatalogos> {
  return { listar: vi.fn<ApiCatalogos['listar']>(async () => catalogos) };
}

/** Repositorio en memoria con las mismas operaciones que el de SQLite. */
export class RepositorioCatalogosEnMemoria implements RepositorioCatalogosDescargados {
  readonly filas = new Map<string, CatalogoDescargado>();

  constructor(iniciales: readonly CatalogoDescargado[] = []) {
    for (const fila of iniciales) this.filas.set(fila.id, fila);
  }

  async listar(): Promise<CatalogoDescargado[]> {
    return [...this.filas.values()];
  }

  async guardar(catalogo: CatalogoDescargado): Promise<void> {
    this.filas.set(catalogo.id, catalogo);
  }

  async borrar(id: string): Promise<void> {
    this.filas.delete(id);
  }
}

/** Archivos falsos: la descarga informa avances y devuelve `catalogos/<id>.pdf`. */
export function crearArchivosFalsos(guardaEnDispositivo = true): Mocked<ArchivosCatalogo> {
  return {
    guardaEnDispositivo,
    descargar: vi.fn<ArchivosCatalogo['descargar']>(async (id, _url, alProgresar) => {
      alProgresar(0.5);
      alProgresar(1);
      return `catalogos/${id}.pdf`;
    }),
    abrir: vi.fn<ArchivosCatalogo['abrir']>(async () => undefined),
    abrirEnLinea: vi.fn<ArchivosCatalogo['abrirEnLinea']>(async () => undefined),
    borrar: vi.fn<ArchivosCatalogo['borrar']>(async () => undefined),
  };
}
