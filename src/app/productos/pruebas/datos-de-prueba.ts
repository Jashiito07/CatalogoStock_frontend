import { Mocked, vi } from 'vitest';

import { ApiProductos } from '../aplicacion/puertos/api-productos.puerto';
import {
  CatalogoDescargado,
  CatalogoLocal,
  FotosLocales,
} from '../aplicacion/puertos/catalogo-local.puerto';
import { claveDeBusqueda, textoBuscable } from '../dominio/catalogo-local';
import { ConsultaProductos, PaginaProductos } from '../dominio/consulta';
import { Marca } from '../dominio/marca';
import { crearProducto, Disponibilidad, normalizarCodigo, Producto, ProductoRemoto } from '../dominio/producto';

/** Marcas de prueba con los colores medidos de docs/diseno/colores-marcas.md (D-43). */
export const YANBAL: Marca = {
  id: 'm-yanbal',
  nombre: 'Yanbal',
  color: '#FC5823',
  colorAcento: null,
  textoSobreColor: '#1E293B',
  textoSobreAcento: null,
  activa: true,
  orden: 0,
};
export const AVON: Marca = {
  id: 'm-avon',
  nombre: 'Avon',
  color: '#FF2469',
  colorAcento: null,
  textoSobreColor: '#0F172A',
  textoSobreAcento: null,
  activa: true,
  orden: 1,
};
export const LBEL: Marca = {
  id: 'm-lbel',
  nombre: "L'Bel",
  color: '#2E1A47',
  colorAcento: null,
  textoSobreColor: '#FFFFFF',
  textoSobreAcento: null,
  activa: true,
  orden: 2,
};
export const LEONISA: Marca = {
  id: 'm-leonisa',
  nombre: 'Leonisa',
  color: '#222221',
  colorAcento: '#F36E21',
  textoSobreColor: '#FFFFFF',
  textoSobreAcento: '#1E293B',
  activa: true,
  orden: 3,
};
export const MARCAS_DE_PRUEBA: readonly Marca[] = [YANBAL, AVON, LBEL, LEONISA];

export function resumenDe(marca: Marca): ProductoRemoto['marca'] {
  const { id, nombre, color, colorAcento, textoSobreColor, textoSobreAcento } = marca;
  return { id, nombre, color, colorAcento, textoSobreColor, textoSobreAcento };
}

/** Producto remoto tal como lo entrega la API (precio en texto). */
export function productoRemoto(
  id: string,
  nombre: string,
  precio: string,
  opciones: {
    marca?: Marca;
    disponibilidad?: Disponibilidad;
    urlImagen?: string | null;
  } = {},
): ProductoRemoto {
  const { marca = YANBAL, disponibilidad = 'DISPONIBLE', urlImagen = null } = opciones;
  return {
    id,
    nombre,
    marca: resumenDe(marca),
    precio,
    descripcion: '',
    disponibilidad,
    imagenes:
      urlImagen === null
        ? []
        : [
            {
              id: `i-${id}`,
              url: urlImagen,
              urlMiniatura: urlImagen.replace(/\.jpg$/, '-m.jpg'),
              orden: 0,
              principal: true,
            },
          ],
  };
}

export function producto(
  id: string,
  nombre: string,
  precio: string,
  opciones: Parameters<typeof productoRemoto>[3] = {},
): Producto {
  return crearProducto(productoRemoto(id, nombre, precio, opciones));
}

export function pagina(
  elementos: readonly Producto[],
  total = elementos.length,
  numero = 1,
): PaginaProductos {
  return { elementos, pagina: numero, tamanio: 20, total };
}

export function crearApiProductosFalsa(): Mocked<ApiProductos> {
  return {
    listarMarcas: vi.fn<ApiProductos['listarMarcas']>(async () => MARCAS_DE_PRUEBA),
    listarProductos: vi.fn<ApiProductos['listarProductos']>(async () => pagina([])),
  };
}

/** Catálogo local en memoria con el mismo filtrado que SQLite (F4). */
export class CatalogoLocalEnMemoria implements CatalogoLocal {
  guardado: CatalogoDescargado | null = null;
  reemplazos = 0;
  falloAlReemplazar: Error | null = null;

  async reemplazar(catalogo: CatalogoDescargado): Promise<void> {
    if (this.falloAlReemplazar) throw this.falloAlReemplazar;
    this.guardado = catalogo;
    this.reemplazos++;
  }

  async listarMarcas(): Promise<readonly Marca[]> {
    return this.guardado?.marcas ?? [];
  }

  async buscar(consulta: ConsultaProductos): Promise<PaginaProductos> {
    const clave = claveDeBusqueda(consulta.busqueda);
    const coincidencias = (this.guardado?.productos ?? []).filter(
      (p) =>
        (!consulta.marcaId || p.marca.id === consulta.marcaId) &&
        (!clave || textoBuscable(p).includes(clave)),
    );
    const inicio = (consulta.pagina - 1) * consulta.tamanio;
    return {
      elementos: coincidencias.slice(inicio, inicio + consulta.tamanio),
      pagina: consulta.pagina,
      tamanio: consulta.tamanio,
      total: coincidencias.length,
    };
  }

  async listarTodos(): Promise<readonly Producto[]> {
    return this.guardado?.productos ?? [];
  }

  async buscarPorIds(ids: readonly string[]): Promise<readonly Producto[]> {
    return (this.guardado?.productos ?? []).filter((p) => ids.includes(p.id));
  }

  async buscarPorCodigo(marcaId: string, codigo: string): Promise<Producto | null> {
    const clave = normalizarCodigo(codigo);
    if (clave === '') return null;
    return (
      (this.guardado?.productos ?? []).find(
        (p) => p.marca.id === marcaId && normalizarCodigo(p.codigo) === clave,
      ) ?? null
    );
  }

  async actualizadoEn(): Promise<string | null> {
    return this.guardado?.actualizadoEn ?? null;
  }
}

/** Fotos en memoria: `local:<url>` como fuente de las guardadas. */
export class FotosLocalesEnMemoria implements FotosLocales {
  readonly guardadas = new Set<string>();
  readonly fallan = new Set<string>();
  conservadas: readonly string[] | null = null;

  constructor(public guardaEnDispositivo = true) {}

  async guardar(url: string): Promise<void> {
    if (this.fallan.has(url)) throw new Error('sin red');
    this.guardadas.add(url);
  }

  async resolver(urls: readonly string[]): Promise<ReadonlyMap<string, string>> {
    return new Map(urls.filter((u) => this.guardadas.has(u)).map((u) => [u, `local:${u}`]));
  }

  async conservarSolo(urls: readonly string[]): Promise<void> {
    this.conservadas = urls;
    for (const url of [...this.guardadas]) if (!urls.includes(url)) this.guardadas.delete(url);
  }
}
