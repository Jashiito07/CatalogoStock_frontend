import { Dinero } from '../../compartido/dominio/dinero';
import { DatosChatbot, DatosGuardados } from '../aplicacion/puertos/datos-chatbot.puerto';
import { Ficha } from '../dominio/ficha';
import { MarcaConocida } from '../dominio/pregunta';

export const MARCAS_CHATBOT: readonly MarcaConocida[] = [
  { id: 'm-avon', nombre: 'Avon' },
  { id: 'm-yanbal', nombre: 'Yanbal' },
  { id: 'm-lbel', nombre: "L'Bel" },
  { id: 'm-leonisa', nombre: 'Leonisa' },
];

const nombreDe = (marcaId: string) => MARCAS_CHATBOT.find((m) => m.id === marcaId)?.nombre ?? '';

export function stock(nombre: string, precio: string, marcaId = 'm-avon', descripcion = ''): Ficha {
  return {
    origen: 'STOCK',
    clave: `p-${nombre}`,
    nombre,
    marcaId,
    marcaNombre: nombreDe(marcaId),
    precio: Dinero.desdeTexto(precio),
    precioNormal: null,
    descripcion,
    codigo: null,
    catalogoId: null,
    catalogoNombre: null,
    pagina: null,
    nota: null,
    estado: null,
  };
}

export function encargo(codigo: string, nombre: string, precio: string, marcaId = 'm-yanbal', descripcion = ''): Ficha {
  return {
    ...stock(nombre, precio, marcaId, descripcion),
    origen: 'ENCARGO',
    clave: `c-${marcaId}/${codigo}`,
    codigo,
    catalogoId: `c-${marcaId}`,
    catalogoNombre: 'Campaña 13',
    pagina: 10,
  };
}

export function agotado(nombre: string, estado: string, marcaId = 'm-avon'): Ficha {
  return { ...stock(nombre, '1.00', marcaId), origen: 'NO_DISPONIBLE', precio: null, estado };
}

export const FICHAS: readonly Ficha[] = [
  stock('Labial Mate Rojo', '6.50', 'm-avon', 'Labial de larga duración. Cont. 3 g.'),
  stock('Crema de Manos', '4.00', 'm-avon'),
  stock('Perfume Dendur', '32.00', 'm-yanbal', 'Eau de Parfum. Cont. 75 ml.'),
  encargo('763', 'Ya! Labial Líquido Mate', '7.00', 'm-yanbal', 'Tono: Wine Red.'),
  encargo('5489', 'Delineador en Gel', '8.00', 'm-yanbal', 'Color: Negro Mate. Cont. 0.35 g.'),
  encargo('2035', 'Ccori Rubí', '44.40', 'm-yanbal', 'Perfume (Parfum). Cont. 50 ml.'),
  encargo('21295', 'Camiseta manga corta · Negro · Talla M', '27.99', 'm-leonisa'),
  encargo('21296', 'Camiseta manga corta · Negro · Talla L', '27.99', 'm-leonisa'),
  encargo('21832', 'Camiseta manga corta · Vino · Talla XL', '24.99', 'm-leonisa'),
];

/** Datos guardados en memoria: cuentan cuántas veces se leen. */
export class DatosChatbotEnMemoria implements DatosChatbot {
  versionActual: string | null = 'v1';
  fichas: readonly Ficha[] = FICHAS;
  agotadas: readonly Ficha[] = [];
  lecturas = 0;
  consultasDeAgotados = 0;

  async version(): Promise<string | null> {
    return this.versionActual;
  }

  async leer(): Promise<Omit<DatosGuardados, 'version'>> {
    this.lecturas++;
    return { fichas: this.fichas, marcas: MARCAS_CHATBOT };
  }

  async noDisponibles(): Promise<readonly Ficha[]> {
    this.consultasDeAgotados++;
    return this.agotadas;
  }

  async producto(id: string): Promise<Ficha | null> {
    return this.fichas.find((f) => f.clave === id) ?? null;
  }
}
