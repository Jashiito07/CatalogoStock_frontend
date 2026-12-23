import { Dinero } from '../../compartido/dominio/dinero';
import { descuentoPromociones, origenDeEncargo } from '../../carrito/dominio/promociones';
import { EntregaElegida, EntregaPedido, esEntregaServidor } from './entrega';

/**
 * Pedidos del Cliente en la app (F6; contrato pedidos.md; D-95, D-113 a D-117). Dominio puro: sin
 * Angular, Ionic, Capacitor ni SQLite. El servidor decide precio, stock y estado (RN-07, RN-11):
 * lo que se guarda aquí es la copia oficial que devolvió o, si aún no se envió, lo que se pidió.
 */

/** Los 10 estados del DERCA, sin agregar otros. */
export const ESTADOS_PEDIDO = [
  'PENDIENTE_SINCRONIZACION',
  'RECIBIDO',
  'PENDIENTE_PAGO',
  'PAGO_EN_REVISION',
  'PAGO_CONFIRMADO',
  'PAGO_RECHAZADO',
  'CONFIRMADO',
  'PREPARADO',
  'ENTREGADO',
  'CANCELADO',
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

export const ETIQUETAS_ESTADO: Readonly<Record<EstadoPedido, string>> = {
  PENDIENTE_SINCRONIZACION: 'Pendiente de sincronización',
  RECIBIDO: 'Recibido',
  PENDIENTE_PAGO: 'Pendiente de pago',
  PAGO_EN_REVISION: 'Pago en revisión',
  PAGO_CONFIRMADO: 'Pago confirmado',
  PAGO_RECHAZADO: 'Pago rechazado',
  CONFIRMADO: 'Confirmado',
  PREPARADO: 'Preparado',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

/** D-115 / PA-04: se cancela en cualquier estado menos Entregado y Cancelado. */
export function esCancelable(estado: EstadoPedido): boolean {
  return estado !== 'ENTREGADO' && estado !== 'CANCELADO';
}

/** D-116 / PA-06: el Cliente cambia o quita líneas solo en Recibido o Pendiente de pago. */
export function esModificable(estado: EstadoPedido): boolean {
  return estado === 'RECIBIDO' || estado === 'PENDIENTE_PAGO';
}

/**
 * D-147: líneas de entrega inmediata sin stock que el Vendedor ya revisó y que el Cliente debe
 * decidir antes de pagar: esperar a que llegue o quitarla del pedido.
 */
export function lineasPorDecidir(pedido: PedidoApp): LineaPedido[] {
  if (pedido.envio !== 'ENVIADO' || pedido.enRevision || !esModificable(pedido.estado)) return [];
  return pedido.lineas.filter((l) => l.tipo === 'INMEDIATA' && l.senal === 'SIN_STOCK' && l.id !== null);
}

export type TipoLinea = 'INMEDIATA' | 'ENCARGO';
export type SenalLinea = 'SIN_STOCK' | 'CODIGO_NO_VIGENTE';

/** D-184: quién recibe el pedido en Ecuador, si es para otra persona. */
export interface Destinatario {
  readonly nombre: string;
  readonly telefono: string;
  readonly ciudad: string;
}

const CELULAR_ECUADOR = /^(?:0|\+593)(9\d{8})$/;
const sinSeparadores = (telefono: string) => telefono.replace(/[\s-]/g, '');
const limpio = (texto: string) => texto.trim().replace(/\s+/g, ' ');

/** Los mismos límites del servidor; `null` si está todo bien. */
export function erroresDestinatario(d: Destinatario): Partial<Record<keyof Destinatario, string>> | null {
  const errores: Partial<Record<keyof Destinatario, string>> = {};
  if ([...limpio(d.nombre)].length < 2) errores.nombre = 'Escribe el nombre de quien recibe.';
  if (!CELULAR_ECUADOR.test(sinSeparadores(d.telefono))) {
    errores.telefono = 'Escribe un celular de Ecuador, por ejemplo 0991234567.';
  }
  if ([...limpio(d.ciudad)].length < 2) errores.ciudad = 'Escribe la ciudad donde se entrega.';
  return Object.keys(errores).length === 0 ? null : errores;
}

/** Textos recortados y el celular en E.164 (`+5939…`). */
export function limpiarDestinatario(d: Destinatario): Destinatario {
  const telefono = sinSeparadores(d.telefono);
  return { nombre: limpio(d.nombre), telefono: telefono.replace(CELULAR_ECUADOR, '+593$1'), ciudad: limpio(d.ciudad) };
}

export interface LineaPedido {
  /** Id de la línea en el servidor; `null` mientras el pedido no se envía (D-147: para quitarla). */
  readonly id: string | null;
  readonly tipo: TipoLinea;
  readonly nombre: string;
  /** D-182: lo que trae gratis; ausente en pedidos anteriores. */
  readonly regalo?: string | null;
  readonly codigos: readonly string[];
  readonly cantidad: number;
  /** `null` si el código ya no está en el catálogo vigente (no suma al total). */
  readonly precioUnitario: Dinero | null;
  readonly total: Dinero;
  readonly senal: SenalLinea | null;
  /** PA-08: el precio que viste, si el servidor puso otro. */
  readonly precioAnterior: Dinero | null;
}

/**
 * Estado del envío de un pedido creado en el celular (RF-SIN-02, RF-SIN-04):
 * `PENDIENTE` está en la cola; `ENVIADO` ya lo recibió el servidor; `RECHAZADO` el servidor no lo
 * aceptó (datos inválidos) y no se reintenta.
 */
export type EstadoEnvio = 'PENDIENTE' | 'ENVIADO' | 'RECHAZADO';

export interface PedidoApp {
  /** El UUID del cambio (pedido creado aquí) o el id del servidor (pedido de otro dispositivo). */
  readonly clave: string;
  readonly idServidor: string | null;
  /** «P-000123»; `null` mientras no llega al servidor. */
  readonly numero: string | null;
  readonly estado: EstadoPedido;
  readonly enRevision: boolean;
  readonly nota: string | null;
  /** D-184: `null` o ausente si lo recibe quien lo hizo. */
  readonly destinatario?: Destinatario | null;
  /** D-195: `null` o ausente en pedidos anteriores. */
  readonly entrega?: EntregaPedido | null;
  /** RF-PED-08: la alternativa o fecha que propuso el Vendedor. */
  readonly notaRevision: string | null;
  readonly subtotalInmediata: Dinero;
  readonly subtotalEncargo: Dinero;
  /**
   * FID (D-99): el pedido usa (o pidió usar) el premio de fidelidad. En un pedido que aún no llega al
   * servidor solo dice que se pidió; el servidor decide (RN-07).
   */
  readonly premioFidelidad: boolean;
  /** FID (D-100): descuento que aplicó el servidor; 0 mientras no llega. */
  readonly descuentoFidelidad: Dinero;
  /**
   * D-137: promoción por productos iguales. Mientras el pedido no llega al servidor es la estimada
   * del carrito; después, la que aplicó el servidor (RN-07).
   */
  readonly descuentoPromociones: Dinero;
  /** Lo que se paga: subtotal, menos la promoción (D-137) y el descuento de fidelidad, más el delivery (D-195). */
  readonly total: Dinero;
  readonly creadoEn: string;
  readonly cancelado: { readonly por: string; readonly motivo: string | null } | null;
  readonly lineas: readonly LineaPedido[];
  readonly envio: EstadoEnvio;
  /** En un `PENDIENTE`, distinto de `null` significa que ya se intentó enviar: pudo haber llegado. */
  readonly errorEnvio: string | null;
  /** APP-01: el Cliente lo canceló sin saber si llegó; la cancelación se envía al volver la conexión. */
  readonly cancelacionPendiente?: boolean;
}

/** Una línea del carrito lista para pedir (solo las disponibles, D-88). */
export type LineaParaPedir =
  | {
      readonly tipo: 'INMEDIATA';
      readonly productoId: string;
      readonly nombre: string;
      readonly cantidad: number;
      readonly precio: Dinero;
    }
  | {
      readonly tipo: 'ENCARGO';
      readonly catalogoId: string;
      readonly codigos: readonly string[];
      readonly nombre: string;
      readonly cantidad: number;
      readonly precio: Dinero;
      /** D-109: oferta 2x1 de la revista (D-173: su promoción es del 2 %). */
      readonly dosPorUno?: boolean;
      readonly regalo?: string | null;
    };

/** Cuerpo de `POST /pedidos` (contrato pedidos.md). */
export interface SolicitudPedido {
  readonly idCambio: string;
  readonly creadoEnDispositivo: string;
  readonly nota?: string;
  readonly destinatario?: Destinatario;
  readonly entrega?: EntregaElegida;
  /** FID (D-99): usar el premio de fidelidad; el servidor decide si hay uno disponible. */
  readonly usarPremio?: boolean;
  readonly lineas: readonly (
    | { tipo: 'INMEDIATA'; productoId: string; cantidad: number; precioVisto: string }
    | { tipo: 'ENCARGO'; catalogoId: string; codigos: string[]; cantidad: number; precioVisto: string }
  )[];
}

export const NOTA_MAXIMA = 300;

/** El servidor acepta hasta 50 productos distintos por pedido (contrato pedidos.md). */
export const LINEAS_MAXIMAS = 50;

/** D-117: nota opcional para el Vendedor (hasta 300); vacía → sin nota. */
export function limpiarNota(texto: string): string | null {
  const limpia = texto.trim().replace(/\s+/g, ' ');
  return limpia === '' ? null : [...limpia].slice(0, NOTA_MAXIMA).join('');
}

/**
 * RN-06 / CA-16: el pedido nuevo nace en el celular como «Pendiente de sincronización», con lo que
 * se pidió y los precios del carrito (todavía no garantizados).
 */
export function nuevoPedido(
  idCambio: string,
  lineas: readonly LineaParaPedir[],
  nota: string | null,
  ahora: Date,
  usarPremio = false,
  destinatario: Destinatario | null = null,
  /** D-195: `costo` es el último conocido del delivery; el servidor pone el definitivo. */
  entrega: { readonly elegida: EntregaElegida; readonly costo: Dinero } | null = null,
): { pedido: PedidoApp; solicitud: SolicitudPedido } {
  if (lineas.length === 0) {
    throw new Error('El carrito no tiene productos disponibles para pedir.');
  }
  if (lineas.length > LINEAS_MAXIMAS) {
    throw new Error(`Un pedido puede tener hasta ${LINEAS_MAXIMAS} productos distintos.`);
  }
  const total = (tipo: TipoLinea) =>
    Dinero.total(lineas.filter((l) => l.tipo === tipo).map((l) => l.precio.multiplicar(l.cantidad)));
  const subtotalInmediata = total('INMEDIATA');
  const subtotalEncargo = total('ENCARGO');
  // D-137: la misma promoción que mostró el carrito, hasta que el servidor dé la oficial.
  const promocion = descuentoPromociones(
    lineas.map((l) => ({
      precio: l.precio,
      cantidad: l.cantidad,
      origen: l.tipo === 'INMEDIATA' ? 'STOCK' : origenDeEncargo(l.codigos, l.dosPorUno === true),
    })),
  );
  const creadoEn = ahora.toISOString();
  return {
    pedido: {
      clave: idCambio,
      idServidor: null,
      numero: null,
      estado: 'PENDIENTE_SINCRONIZACION',
      enRevision: false,
      nota,
      destinatario,
      entrega: entrega === null ? null : { ...entrega.elegida, costo: entrega.costo.aTexto(), costoEncomienda: null },
      notaRevision: null,
      subtotalInmediata,
      subtotalEncargo,
      premioFidelidad: usarPremio,
      descuentoFidelidad: Dinero.cero(),
      descuentoPromociones: promocion,
      total: subtotalInmediata
        .sumar(subtotalEncargo)
        .restarHastaCero(promocion)
        .sumar(entrega?.costo ?? Dinero.cero()),
      creadoEn,
      cancelado: null,
      envio: 'PENDIENTE',
      errorEnvio: null,
      lineas: lineas.map((l) => ({
        id: null,
        tipo: l.tipo,
        nombre: l.nombre,
        regalo: l.tipo === 'ENCARGO' ? (l.regalo ?? null) : null,
        codigos: l.tipo === 'ENCARGO' ? [...l.codigos] : [],
        cantidad: l.cantidad,
        precioUnitario: l.precio,
        total: l.precio.multiplicar(l.cantidad),
        senal: null,
        precioAnterior: null,
      })),
    },
    solicitud: {
      idCambio,
      creadoEnDispositivo: creadoEn,
      ...(nota === null ? {} : { nota }),
      ...(destinatario === null ? {} : { destinatario }),
      ...(entrega === null ? {} : { entrega: entrega.elegida }),
      ...(usarPremio ? { usarPremio: true } : {}),
      lineas: lineas.map((l) =>
        l.tipo === 'INMEDIATA'
          ? { tipo: 'INMEDIATA', productoId: l.productoId, cantidad: l.cantidad, precioVisto: l.precio.aTexto() }
          : {
              tipo: 'ENCARGO',
              catalogoId: l.catalogoId,
              codigos: [...l.codigos],
              cantidad: l.cantidad,
              precioVisto: l.precio.aTexto(),
            },
      ),
    },
  };
}

/** Respuesta del servidor (contrato pedidos.md), ya validada. */
export interface PedidoServidor {
  readonly id: string;
  readonly numero: string;
  readonly estado: EstadoPedido;
  readonly enRevision: boolean;
  readonly nota: string | null;
  /** D-184: opcional para tolerar un servidor anterior. */
  readonly destinatario?: Destinatario | null;
  /** D-195: opcionales para tolerar un servidor anterior. */
  readonly entrega?: Omit<EntregaPedido, 'costo'> | null;
  readonly costoEnvio?: string;
  readonly notaRevision: string | null;
  readonly subtotalInmediata: string;
  readonly subtotalEncargo: string;
  /** FID: opcionales para tolerar un servidor anterior. */
  readonly premioFidelidad?: boolean;
  readonly descuentoFidelidad?: string;
  /** D-137: opcional para tolerar un servidor anterior. */
  readonly descuentoPromociones?: string;
  readonly total: string;
  readonly creadoEnDispositivo: string;
  readonly cancelacion: { readonly por: string; readonly motivo: string | null } | null;
  readonly lineas: readonly {
    /** Opcional para tolerar un servidor anterior. */
    readonly id?: string;
    readonly tipo: TipoLinea;
    readonly nombre: string;
    /** D-182: opcional para tolerar un servidor anterior. */
    readonly regalo?: string | null;
    readonly codigos: readonly string[];
    readonly cantidad: number;
    readonly precioUnitario: string | null;
    readonly total: string;
    readonly senal: SenalLinea | null;
    readonly precioAnterior: string | null;
  }[];
}

/** CA-18: la copia oficial del servidor reemplaza a la local. */
export function desdeServidor(servidor: PedidoServidor, clave: string): PedidoApp {
  const dinero = (texto: string | null) => (texto === null ? null : Dinero.desdeTexto(texto));
  return {
    clave,
    idServidor: servidor.id,
    numero: servidor.numero,
    estado: servidor.estado,
    enRevision: servidor.enRevision,
    nota: servidor.nota,
    destinatario: servidor.destinatario ?? null,
    entrega: servidor.entrega ? { ...servidor.entrega, costo: servidor.costoEnvio ?? '0.00' } : null,
    notaRevision: servidor.notaRevision,
    subtotalInmediata: Dinero.desdeTexto(servidor.subtotalInmediata),
    subtotalEncargo: Dinero.desdeTexto(servidor.subtotalEncargo),
    premioFidelidad: servidor.premioFidelidad ?? false,
    descuentoFidelidad: Dinero.desdeTexto(servidor.descuentoFidelidad ?? '0'),
    descuentoPromociones: Dinero.desdeTexto(servidor.descuentoPromociones ?? '0'),
    total: Dinero.desdeTexto(servidor.total),
    creadoEn: servidor.creadoEnDispositivo,
    cancelado: servidor.cancelacion === null ? null : { por: servidor.cancelacion.por, motivo: servidor.cancelacion.motivo },
    envio: 'ENVIADO',
    errorEnvio: null,
    lineas: servidor.lineas.map((l) => ({
      id: l.id ?? null,
      tipo: l.tipo,
      nombre: l.nombre,
      regalo: l.regalo ?? null,
      codigos: [...l.codigos],
      cantidad: l.cantidad,
      precioUnitario: dinero(l.precioUnitario),
      total: Dinero.desdeTexto(l.total),
      senal: l.senal,
      precioAnterior: dinero(l.precioAnterior),
    })),
  };
}

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esDineroTexto = (v: unknown): v is string => esTexto(v) && /^\d+(\.\d{1,2})?$/.test(v);
const esDineroONulo = (v: unknown): boolean => v === null || esDineroTexto(v);

function esLineaServidor(valor: unknown): boolean {
  if (typeof valor !== 'object' || valor === null) return false;
  const l = valor as Record<string, unknown>;
  return (
    (l['id'] === undefined || esTexto(l['id'])) &&
    (l['tipo'] === 'INMEDIATA' || l['tipo'] === 'ENCARGO') &&
    esTexto(l['nombre']) &&
    (l['regalo'] === undefined || l['regalo'] === null || esTexto(l['regalo'])) &&
    Array.isArray(l['codigos']) &&
    l['codigos'].every(esTexto) &&
    Number.isInteger(l['cantidad']) &&
    esDineroONulo(l['precioUnitario']) &&
    esDineroTexto(l['total']) &&
    (l['senal'] === null || l['senal'] === 'SIN_STOCK' || l['senal'] === 'CODIGO_NO_VIGENTE') &&
    esDineroONulo(l['precioAnterior'])
  );
}

function esDestinatarioONulo(valor: unknown): boolean {
  if (valor === undefined || valor === null) return true;
  if (typeof valor !== 'object') return false;
  const d = valor as Record<string, unknown>;
  return esTexto(d['nombre']) && esTexto(d['telefono']) && esTexto(d['ciudad']);
}

/** Valida la respuesta del servidor antes de guardarla (nunca se confía a ciegas). */
export function esPedidoServidor(valor: unknown): valor is PedidoServidor {
  if (typeof valor !== 'object' || valor === null) return false;
  const p = valor as Record<string, unknown>;
  const cancelacion = p['cancelacion'];
  return (
    esTexto(p['id']) &&
    esTexto(p['numero']) &&
    (ESTADOS_PEDIDO as readonly unknown[]).includes(p['estado']) &&
    typeof p['enRevision'] === 'boolean' &&
    (p['nota'] === null || esTexto(p['nota'])) &&
    esDestinatarioONulo(p['destinatario']) &&
    esEntregaServidor(p['entrega']) &&
    (p['costoEnvio'] === undefined || esDineroTexto(p['costoEnvio'])) &&
    (p['notaRevision'] === null || esTexto(p['notaRevision'])) &&
    esDineroTexto(p['subtotalInmediata']) &&
    esDineroTexto(p['subtotalEncargo']) &&
    (p['premioFidelidad'] === undefined || typeof p['premioFidelidad'] === 'boolean') &&
    (p['descuentoFidelidad'] === undefined || esDineroTexto(p['descuentoFidelidad'])) &&
    (p['descuentoPromociones'] === undefined || esDineroTexto(p['descuentoPromociones'])) &&
    esDineroTexto(p['total']) &&
    esTexto(p['creadoEnDispositivo']) &&
    (cancelacion === null ||
      (typeof cancelacion === 'object' && esTexto((cancelacion as Record<string, unknown>)['por']))) &&
    Array.isArray(p['lineas']) &&
    p['lineas'].every(esLineaServidor)
  );
}
