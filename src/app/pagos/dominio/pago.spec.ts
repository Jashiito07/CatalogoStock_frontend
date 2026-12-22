import {
  etapaPago,
  hoyEnEcuador,
  MENSAJE_COMPROBANTE_FALTA,
  MENSAJE_COMPROBANTE_TAMANIO,
  MENSAJE_COMPROBANTE_TIPO,
  MENSAJE_FECHA,
  MENSAJE_REFERENCIA,
  normalizarMonto,
  validarComprobante,
  validarFecha,
  validarReferencia,
} from './pago';

describe('Pago en la app (F7, contrato pagos.md)', () => {
  it('ubica el paso del pago según el estado oficial del pedido', () => {
    expect(etapaPago('PENDIENTE_SINCRONIZACION', false)).toBe('SIN_PAGO');
    expect(etapaPago('RECIBIDO', false)).toBe('ELEGIR');
    // D-124: en revisión primero responde el Vendedor.
    expect(etapaPago('RECIBIDO', true)).toBe('ESPERA_REVISION');
    expect(etapaPago('PENDIENTE_PAGO', true)).toBe('ESPERA_REVISION');
    expect(etapaPago('PENDIENTE_PAGO', false)).toBe('REGISTRAR');
    // RN-01: con el comprobante enviado, el pago sigue en revisión.
    expect(etapaPago('PAGO_EN_REVISION', false)).toBe('VERIFICANDO');
    expect(etapaPago('PAGO_RECHAZADO', false)).toBe('RECHAZADO');
    for (const estado of ['PAGO_CONFIRMADO', 'CONFIRMADO', 'PREPARADO', 'ENTREGADO'] as const) {
      expect(etapaPago(estado, false)).toBe('PAGADO');
    }
    expect(etapaPago('CANCELADO', false)).toBe('CANCELADO');
  });

  it('PA-13: el comprobante es JPG, PNG o PDF de hasta 5 MB', () => {
    expect(validarComprobante(null)).toBe(MENSAJE_COMPROBANTE_FALTA);
    expect(validarComprobante({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validarComprobante({ type: 'application/pdf', size: 5 * 1024 * 1024 })).toBeNull();
    expect(validarComprobante({ type: 'image/gif', size: 1000 })).toBe(MENSAJE_COMPROBANTE_TIPO);
    expect(validarComprobante({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe(MENSAJE_COMPROBANTE_TAMANIO);
  });

  it('normaliza el monto (coma o punto) y valida la referencia', () => {
    expect(normalizarMonto(' 25,5 ')).toBe('25.50');
    expect(normalizarMonto('007')).toBe('7.00');
    expect(normalizarMonto('0')).toBeNull();
    expect(normalizarMonto('12.345')).toBeNull();
    expect(normalizarMonto('abc')).toBeNull();
    expect(validarReferencia('0012-34/5')).toBeNull();
    expect(validarReferencia('ab')).toBe(MENSAJE_REFERENCIA);
  });

  it('la fecha usa el día de Ecuador y no puede ser futura', () => {
    const ahora = new Date('2026-12-09T03:00:00.000Z'); // 22:00 del 8 en Ecuador
    expect(hoyEnEcuador(ahora)).toBe('2026-12-08');
    expect(validarFecha('2026-12-08', ahora)).toBeNull();
    expect(validarFecha('2026-12-09', ahora)).toBe(MENSAJE_FECHA);
    expect(validarFecha('', ahora)).toBe(MENSAJE_FECHA);
  });
});
