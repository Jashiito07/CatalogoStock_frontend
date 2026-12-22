import { ApiPagos } from '../aplicacion/puertos/pagos.puertos';
import { CuentaBancaria, DatosRegistroPago, DatosTransferencia, PagoServidor, RevisionComprobante } from '../dominio/pago';

export const ID_PEDIDO = 'c0a10000-0000-4000-8000-000000000001';

export const CUENTA: CuentaBancaria = {
  id: 'k1',
  banco: 'Banco Pichincha',
  tipo: 'AHORROS',
  numero: '2200123456',
  titular: 'Carina Quintero',
  identificacion: '1312345678',
};

export function pagoServidor(parcial: Partial<PagoServidor> = {}): PagoServidor {
  return {
    id: 'pago-1',
    pedidoId: ID_PEDIDO,
    metodo: 'TRANSFERENCIA',
    estado: 'EN_REVISION',
    monto: '25.00',
    totalPedido: '25.00',
    montoCoincide: true,
    fecha: '2026-12-08',
    referencia: 'REF-123',
    comprobante: { tipo: 'image/jpeg', tamanioBytes: 1200 },
    motivoRechazo: null,
    creadoEn: '2026-12-08T20:00:00.000Z',
    revisadoEn: null,
    ...parcial,
  };
}

export function pagoEfectivo(parcial: Partial<PagoServidor> = {}): PagoServidor {
  return pagoServidor({ metodo: 'EFECTIVO', referencia: null, comprobante: null, porCobrar: false, ...parcial });
}

/** Doble de la API de pagos: guarda las llamadas para comprobarlas. */
export class ApiPagosFalsa implements ApiPagos {
  cuentas: readonly CuentaBancaria[] = [CUENTA];
  total = '25.00';
  pagos: PagoServidor[] = [];
  error: Error | null = null;
  readonly llamadas: { metodo: string; idPedido: string; idCambio?: string; datos?: DatosRegistroPago }[] = [];

  private fallar(): void {
    if (this.error !== null) throw this.error;
  }

  async elegirTransferencia(idPedido: string, idCambio: string): Promise<readonly CuentaBancaria[]> {
    this.llamadas.push({ metodo: 'elegir', idPedido, idCambio });
    this.fallar();
    return this.cuentas;
  }

  revision: RevisionComprobante = { lectura: 'PARECE', repetido: false };

  async elegirEfectivo(idPedido: string, idCambio: string): Promise<void> {
    this.llamadas.push({ metodo: 'efectivo', idPedido, idCambio });
    this.fallar();
  }

  async revisarComprobante(idPedido: string): Promise<RevisionComprobante> {
    this.llamadas.push({ metodo: 'revisar', idPedido });
    this.fallar();
    return this.revision;
  }

  async transferencia(idPedido: string): Promise<DatosTransferencia> {
    this.llamadas.push({ metodo: 'transferencia', idPedido });
    this.fallar();
    return { total: this.total, cuentas: this.cuentas };
  }

  async registrar(idPedido: string, idCambio: string, datos: DatosRegistroPago): Promise<PagoServidor> {
    this.llamadas.push({ metodo: 'registrar', idPedido, idCambio, datos });
    this.fallar();
    const pago = pagoServidor({ monto: datos.monto, referencia: datos.referencia || null, fecha: datos.fecha });
    this.pagos.unshift(pago);
    return pago;
  }

  async historial(idPedido: string): Promise<readonly PagoServidor[]> {
    this.llamadas.push({ metodo: 'historial', idPedido });
    this.fallar();
    return this.pagos;
  }
}
