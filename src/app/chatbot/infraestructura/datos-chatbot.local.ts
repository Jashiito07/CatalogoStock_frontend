import { GestionCarrito } from '../../carrito/aplicacion/gestion-carrito';
import { CopiaProducto, Linea, textoNoDisponible } from '../../carrito/dominio/carrito';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { CodigoEncargo, nombreConTono, NOTA_DOS_POR_UNO } from '../../catalogos/dominio/codigo-encargo';
import { Conectividad } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import { SincronizarCatalogo } from '../../productos/aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { CatalogoLocal } from '../../productos/aplicacion/puertos/catalogo-local.puerto';
import { Producto } from '../../productos/dominio/producto';
import { DatosChatbot, DatosGuardados } from '../aplicacion/puertos/datos-chatbot.puerto';
import { Ficha } from '../dominio/ficha';
import { MarcaConocida } from '../dominio/pregunta';

const SIN_CATALOGO = { codigo: null, catalogoId: null, catalogoNombre: null, pagina: null, nota: null } as const;

export function fichaDeProducto(producto: Producto): Ficha {
  return {
    ...SIN_CATALOGO,
    origen: producto.disponibilidad === 'DISPONIBLE' ? 'STOCK' : 'NO_DISPONIBLE',
    clave: producto.id,
    nombre: producto.nombre,
    marcaId: producto.marca.id,
    marcaNombre: producto.marca.nombre,
    precio: producto.precio,
    precioNormal: null,
    descripcion: producto.descripcion,
    estado: null,
  };
}

export function fichaDeCodigo(codigo: CodigoEncargo): Ficha {
  let nota: string | null = null;
  if (codigo.combinacion !== null) nota = 'Ese precio es por los dos productos del SET: al pedirlo eliges el otro.';
  else if (codigo.dosPorUno) nota = NOTA_DOS_POR_UNO;
  return {
    origen: 'ENCARGO',
    clave: `${codigo.catalogoId}/${codigo.codigo}`,
    nombre: nombreConTono(codigo),
    marcaId: codigo.marcaId,
    marcaNombre: codigo.marcaNombre,
    precio: codigo.precio,
    precioNormal: codigo.precioNormal,
    descripcion: codigo.descripcion ?? '',
    codigo: codigo.codigo,
    catalogoId: codigo.catalogoId,
    catalogoNombre: codigo.catalogoNombre,
    pagina: codigo.pagina,
    nota,
    estado: null,
  };
}

function fichaNoDisponible({ item, remoto }: Linea<CopiaProducto>): Ficha {
  return {
    ...SIN_CATALOGO,
    origen: 'NO_DISPONIBLE',
    clave: item.productoId,
    nombre: item.nombre,
    marcaId: item.marcaId,
    marcaNombre: item.marcaNombre,
    precio: null,
    precioNormal: null,
    descripcion: '',
    estado: textoNoDisponible(remoto),
  };
}

/** Une los productos en stock y los códigos por encargo guardados en SQLite (PA-10, D-179). */
export class DatosChatbotLocal implements DatosChatbot {
  constructor(
    private readonly catalogo: CatalogoLocal,
    private readonly sincronizar: SincronizarCatalogo,
    private readonly encargo: IndiceEncargo,
    private readonly carrito: GestionCarrito,
    private readonly conectividad: Conectividad,
    private readonly usuarioId: () => string | null,
  ) {}

  async version(): Promise<string | null> {
    await this.descargarSiFalta();
    const fechas = await Promise.all([this.catalogo.actualizadoEn(), this.encargo.actualizadoEn()]);
    return fechas.every((f) => f === null) ? null : fechas.join('|');
  }

  async leer(): Promise<Omit<DatosGuardados, 'version'>> {
    const [productos, marcas, codigos, marcasDeCodigos] = await Promise.all([
      this.catalogo.listarTodos(),
      this.catalogo.listarMarcas(),
      this.encargo.todos(),
      this.encargo.marcas(),
    ]);
    const porId = new Map<string, MarcaConocida>();
    for (const { id, nombre } of [...marcas, ...marcasDeCodigos]) porId.set(id, { id, nombre });
    return {
      fichas: [...productos.map(fichaDeProducto), ...codigos.map(fichaDeCodigo)],
      marcas: [...porId.values()],
    };
  }

  async noDisponibles(): Promise<readonly Ficha[]> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) return [];
    const [carrito, guardados] = await Promise.all([
      this.carrito.cargarCarrito(usuarioId),
      this.carrito.cargarGuardados(usuarioId),
    ]);
    const porId = new Map<string, Ficha>();
    for (const linea of [...carrito.lineas, ...guardados]) {
      if (!linea.disponible) porId.set(linea.item.productoId, fichaNoDisponible(linea));
    }
    return [...porId.values()];
  }

  async producto(id: string): Promise<Ficha | null> {
    const [producto] = await this.catalogo.buscarPorIds([id]);
    return producto === undefined ? null : fichaDeProducto(producto);
  }

  /** Solo la primera vez y con conexión: después se responde sin llamar a la API (CA-32). */
  private async descargarSiFalta(): Promise<void> {
    const [stock, encargo] = await Promise.all([this.catalogo.actualizadoEn(), this.encargo.actualizadoEn()]);
    if ((stock !== null && encargo !== null) || !(await this.conectividad.estaConectado())) return;
    await Promise.allSettled([
      stock === null ? this.sincronizar.ejecutar() : null,
      encargo === null ? this.encargo.actualizar() : null,
    ]);
  }
}
