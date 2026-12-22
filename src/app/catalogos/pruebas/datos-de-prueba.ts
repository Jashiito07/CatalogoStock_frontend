import { Mocked, vi } from 'vitest';

import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { ArchivosCatalogo } from '../aplicacion/puertos/archivos-catalogo.puerto';
import { RepositorioCatalogosDescargados } from '../aplicacion/puertos/repositorio-catalogos.puerto';
import { ClaveCodigo, IndiceEncargoLocal, MarcaConIndice } from '../aplicacion/puertos/indice-encargo.puerto';
import { Catalogo, CatalogoDescargado } from '../dominio/catalogo';
import { IndicePaginas, InfoPaginas } from '../dominio/revista';
import { aCodigoEncargo, CodigoEncargo, CodigoRemoto } from '../dominio/codigo-encargo';

export const ID_YANBAL = '0b5b6f0e-1111-4c4c-9a9a-000000000001';
export const ID_LEONISA = '0b5b6f0e-2222-4c4c-9a9a-000000000002';
export const ID_ARCHIVADO = '0b5b6f0e-3333-4c4c-9a9a-000000000003';

/** Catálogo tal como lo entrega `GET /catalogos`. */
export function catalogo(
  id: string,
  nombre: string,
  opciones: {
    marca?: 'yanbal' | 'leonisa';
    tamanioBytes?: number;
    estado?: Catalogo['estado'];
    paginas?: InfoPaginas | null;
  } = {},
): Catalogo {
  const { marca = 'yanbal', tamanioBytes = 12 * 1024 * 1024, estado = 'VIGENTE', paginas = null } = opciones;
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
    paginas,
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
    paginas: null,
  };
}

/** D-119, parte E: ficha de un catálogo con la revista guardada en el celular. */
export function revistaDescargada(c: Catalogo, paginas = 3): CatalogoDescargado {
  return { ...descargado(c), rutaLocal: `catalogos/revistas/${c.id}`, paginas };
}

export function crearApiCatalogosFalsa(
  catalogos: readonly Catalogo[] = [CAMPANIA_YANBAL, CAMPANIA_LEONISA],
  codigos: Readonly<Record<string, readonly CodigoRemoto[]>> = {},
): Mocked<ApiCatalogos> {
  return {
    listar: vi.fn<ApiCatalogos['listar']>(async () => catalogos),
    listarCodigos: vi.fn<ApiCatalogos['listarCodigos']>(async (id) => codigos[id] ?? []),
    listarPaginas: vi.fn<ApiCatalogos['listarPaginas']>(async (id) => indicePaginas(id, 3)),
    imagenPagina: vi.fn<ApiCatalogos['imagenPagina']>(async (url) => new Blob([url], { type: 'image/webp' })),
  };
}

/** D-119: índice de páginas LISTA de un catálogo, como `GET /catalogos/{id}/paginas`. */
export function indicePaginas(id: string, total: number): IndicePaginas {
  const base = `/api/v1/catalogos/${id}/paginas`;
  return {
    estado: 'LISTA',
    total,
    paginas: Array.from({ length: total }, (_, i) => ({
      numero: i + 1,
      url: `${base}/${i + 1}`,
      urlMiniatura: `${base}/${i + 1}?tamanio=miniatura`,
    })),
  };
}

/** Código del índice tal como lo entrega `GET /catalogos/{id}/codigos` al Cliente. Ficticio. */
export function codigoRemoto(codigo: string, nombre: string, precio: string, extra: Partial<CodigoRemoto> = {}): CodigoRemoto {
  return { codigo, nombre, precio, precioNormal: null, pagina: 1, dosPorUno: false, combinacion: null, ...extra };
}

/** Índice de prueba de la campaña Yanbal: suelto, set, 2 X 1 y SET de combinación (D-103, D-109, D-111). */
export const CODIGOS_YANBAL: readonly CodigoRemoto[] = [
  codigoRemoto('2037', 'Ohm Now Parfum', '39.00', { precioNormal: '78.00', pagina: 127 }),
  codigoRemoto('79968', 'Set: Ccori Parfum 50 ml + Loción Perfumada 200 ml', '44.50', { pagina: 10 }),
  codigoRemoto('4082', 'Hydra-Lip Labial – Rosa', '18.00', { dosPorUno: true, pagina: 71 }),
  codigoRemoto('4683', 'Rímel Alargador – Negro', '19.50', {
    precioNormal: '39.00',
    pagina: 66,
    combinacion: { grupo: 'p66-1', parte: 1 },
  }),
  codigoRemoto('5013', 'Rímel Alargador – Marrón', '19.50', {
    precioNormal: '39.00',
    pagina: 66,
    combinacion: { grupo: 'p66-1', parte: 1 },
  }),
  codigoRemoto('5104', 'Delineador Tattoo', '19.50', {
    precioNormal: '39.00',
    pagina: 66,
    combinacion: { grupo: 'p66-1', parte: 2 },
  }),
];

/** Índice local en memoria con el mismo comportamiento que el de SQLite. */
export class IndiceEncargoEnMemoria implements IndiceEncargoLocal {
  codigos: CodigoEncargo[] = [];
  fecha: string | null = null;

  async reemplazar(codigos: readonly CodigoEncargo[], actualizadoEn: string): Promise<void> {
    this.codigos = [...codigos];
    this.fecha = actualizadoEn;
  }

  async actualizadoEn(): Promise<string | null> {
    return this.fecha;
  }

  async todos(): Promise<CodigoEncargo[]> {
    return this.codigos;
  }

  async marcas(): Promise<MarcaConIndice[]> {
    const mapa = new Map(this.codigos.map((c) => [c.marcaId, c.marcaNombre]));
    return [...mapa].map(([id, nombre]) => ({ id, nombre }));
  }

  async buscar(marcaId: string, codigo: string): Promise<CodigoEncargo[]> {
    return this.codigos.filter((c) => c.marcaId === marcaId && c.codigo === codigo);
  }

  async delGrupo(catalogoId: string, grupo: string): Promise<CodigoEncargo[]> {
    return this.codigos.filter((c) => c.catalogoId === catalogoId && c.combinacion?.grupo === grupo);
  }

  async delCatalogo(catalogoId: string): Promise<CodigoEncargo[]> {
    return this.codigos.filter((c) => c.catalogoId === catalogoId);
  }

  async buscarClaves(claves: readonly ClaveCodigo[]): Promise<CodigoEncargo[]> {
    return this.codigos.filter((c) => claves.some((k) => k.catalogoId === c.catalogoId && k.codigo === c.codigo));
  }
}

/** El índice de Yanbal ya convertido a códigos locales. */
export function codigosYanbalLocales(): CodigoEncargo[] {
  return CODIGOS_YANBAL.map((r) =>
    aCodigoEncargo(r, { id: ID_YANBAL, nombre: 'Campaña 12', marcaId: 'm-yanbal', marcaNombre: 'Yanbal' }),
  );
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
    descargarRevista: vi.fn<ArchivosCatalogo['descargarRevista']>(async (id, _paginas, alProgresar) => {
      alProgresar(0.5);
      alProgresar(1);
      return `catalogos/revistas/${id}`;
    }),
    urlPaginaGuardada: vi.fn<ArchivosCatalogo['urlPaginaGuardada']>(
      async (ruta, numero, tamanio) => `http://localhost/_capacitor_file_/${ruta}/${numero}-${tamanio}.webp`,
    ),
    borrar: vi.fn<ArchivosCatalogo['borrar']>(async () => undefined),
  };
}
