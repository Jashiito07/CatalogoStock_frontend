import { Dinero } from '../../compartido/dominio/dinero';

/**
 * D-195: cómo recibe el Cliente su pedido. Retirarlo no cuesta; el delivery (dentro de la ciudad del
 * Vendedor) suma su costo al total; la encomienda (otra ciudad) se paga aparte y no entra en el total
 * (D-197). El costo lo pone siempre el servidor (RN-07). Los mismos límites del servidor.
 */
export type TipoEntrega = 'RETIRO' | 'DELIVERY' | 'ENCOMIENDA';

export interface EntregaElegida {
  readonly tipo: TipoEntrega;
  readonly direccion: string | null;
  readonly ubicacionPorWhatsapp: boolean;
  readonly destino: string | null;
  readonly transporte: string | null;
}

/** La del pedido. Los montos van como texto decimal, igual que en la API y en SQLite. */
export interface EntregaPedido extends EntregaElegida {
  /** Delivery: ya está dentro del total; «0.00» en los demás. */
  readonly costo: string;
  /** Encomienda: lo que anotó el Vendedor; se paga aparte. */
  readonly costoEncomienda: string | null;
}

/** Lo que hay en el formulario del carrito. */
export interface FormularioEntrega {
  readonly tipo: TipoEntrega | null;
  readonly direccion: string;
  readonly ubicacionPorWhatsapp: boolean;
  readonly destino: string;
  readonly transporte: string;
}

export const ENTREGA_VACIA: FormularioEntrega = {
  tipo: null,
  direccion: '',
  ubicacionPorWhatsapp: false,
  destino: '',
  transporte: '',
};

/** Lo que cobra el Vendedor por el delivery y la ciudad donde lo hace. */
export interface Delivery {
  readonly costo: string;
  readonly ciudad: string | null;
}

/** Hasta conocer el de la tienda (por ejemplo, la primera vez sin conexión). */
export const DELIVERY_INICIAL: Delivery = { costo: '1.50', ciudad: null };

export const DIRECCION_MAXIMA = 200;
export const DESTINO_MAXIMO = 80;
export const TRANSPORTE_MAXIMO = 80;

const limpio = (texto: string) => texto.trim().replace(/\s+/g, ' ');
const largo = (texto: string) => [...limpio(texto)].length;
const clave = (texto: string) => limpio(texto).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export type ErroresEntrega = Partial<Record<'tipo' | 'direccion' | 'destino' | 'transporte', string>>;

/** `ciudadDeQuienRecibe`: la de «Otra persona» (D-184), o `null` si lo recibe quien lo hizo. */
export function erroresEntrega(
  f: FormularioEntrega,
  delivery: Delivery,
  ciudadDeQuienRecibe: string | null,
): ErroresEntrega | null {
  const errores: ErroresEntrega = {};
  if (f.tipo === null) errores.tipo = 'Elige cómo recibes tu pedido.';
  if (f.tipo === 'DELIVERY') {
    if (!f.ubicacionPorWhatsapp && largo(f.direccion) < 5) errores.direccion = 'Escribe la dirección o elige enviar tu ubicación.';
    if (ciudadDeQuienRecibe && delivery.ciudad !== null && clave(ciudadDeQuienRecibe) !== clave(delivery.ciudad)) {
      errores.tipo = `El delivery es solo en ${delivery.ciudad}. Para ${limpio(ciudadDeQuienRecibe)}, elige encomienda.`;
    }
  }
  if (f.tipo === 'ENCOMIENDA') {
    if (largo(f.destino) < 2) errores.destino = 'Escribe la ciudad de destino.';
    if (largo(f.transporte) === 1) errores.transporte = 'Escribe el nombre del transporte o déjalo vacío.';
  }
  return Object.keys(errores).length === 0 ? null : errores;
}

/** Solo lo que corresponde al tipo elegido, con los textos recortados. */
export function limpiarEntrega(f: FormularioEntrega): EntregaElegida | null {
  if (f.tipo === null) return null;
  const texto = (valor: string) => limpio(valor) || null;
  const delivery = f.tipo === 'DELIVERY';
  const encomienda = f.tipo === 'ENCOMIENDA';
  return {
    tipo: f.tipo,
    direccion: delivery && !f.ubicacionPorWhatsapp ? texto(f.direccion) : null,
    ubicacionPorWhatsapp: delivery && f.ubicacionPorWhatsapp,
    destino: encomienda ? texto(f.destino) : null,
    transporte: encomienda ? texto(f.transporte) : null,
  };
}

export function costoDeEntrega(tipo: TipoEntrega | null, delivery: Delivery): Dinero {
  return tipo === 'DELIVERY' ? Dinero.desdeTexto(delivery.costo) : Dinero.cero();
}

/** «Delivery a Calle Olmedo 12», «Encomienda a Loja, por Cooperativa Loja»… */
export function describirEntrega(e: EntregaElegida): string {
  if (e.tipo === 'RETIRO') return 'Lo retiro yo';
  if (e.tipo === 'DELIVERY') return e.direccion === null ? 'Delivery (ubicación por WhatsApp)' : `Delivery a ${e.direccion}`;
  return `Encomienda a ${e.destino ?? 'otra ciudad'}, por ${e.transporte ?? 'cualquier transporte que llegue'}`;
}

const esTextoONulo = (v: unknown) => v === null || typeof v === 'string';

/** `undefined` o `null`: servidor o pedido anterior a D-195. */
export function esEntregaServidor(valor: unknown): boolean {
  if (valor === undefined || valor === null) return true;
  if (typeof valor !== 'object') return false;
  const e = valor as Record<string, unknown>;
  return (
    (e['tipo'] === 'RETIRO' || e['tipo'] === 'DELIVERY' || e['tipo'] === 'ENCOMIENDA') &&
    typeof e['ubicacionPorWhatsapp'] === 'boolean' &&
    ['direccion', 'destino', 'transporte', 'costoEncomienda'].every((campo) => esTextoONulo(e[campo]))
  );
}
