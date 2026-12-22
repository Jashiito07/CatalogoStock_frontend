import { estaSilenciado, horasOlvidado, textoDelOlvido } from './recordatorio';

const AHORA = new Date('2026-12-22T12:00:00Z');

describe('recordatorio del carrito (D-180)', () => {
  it.each([
    [2, '2026-12-22T09:00:00Z', 3],
    [2, '2026-12-22T09:01:00Z', null],
    [1, '2026-12-19T12:00:00Z', 72],
    [0, '2026-12-19T12:00:00Z', null],
    [2, null, null],
    [2, 'no es fecha', null],
    [2, '2026-12-23T12:00:00Z', null],
  ])('%s unidades desde %s → %s horas', (unidades, cambio, horas) => {
    expect(horasOlvidado(unidades, cambio, AHORA)).toBe(horas);
  });

  it('«Ahora no» dura un día', () => {
    expect(estaSilenciado(null, AHORA)).toBe(false);
    expect(estaSilenciado('2026-12-21T13:00:00Z', AHORA)).toBe(true);
    expect(estaSilenciado('2026-12-21T12:00:00Z', AHORA)).toBe(false);
  });

  it.each([
    [1, 5, 'Tienes 1 producto en tu carrito desde hace 5 horas.'],
    [3, 30, 'Tienes 3 productos en tu carrito desde hace 1 día.'],
    [3, 50, 'Tienes 3 productos en tu carrito desde hace 2 días.'],
  ])('%s unidades y %s horas', (unidades, horas, texto) => expect(textoDelOlvido(unidades, horas)).toBe(texto));
});
