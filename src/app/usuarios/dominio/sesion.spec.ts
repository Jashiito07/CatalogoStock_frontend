import { SESION_DE_PRUEBA } from '../pruebas/datos-de-prueba';
import {
  accesoVencido,
  correoVerificado,
  diasParaVerificar,
  esSesion,
  esUsuario,
  primerNombre,
} from './sesion';

describe('Sesión (contrato de usuarios, D-09, D-10)', () => {
  it('reconoce una sesión con la forma del contrato', () => {
    expect(esSesion(SESION_DE_PRUEBA)).toBe(true);
  });

  it.each([
    ['nulo', null],
    ['texto', 'sesion'],
    ['sin token de acceso', { ...SESION_DE_PRUEBA, tokenAcceso: '' }],
    ['sin token de renovación', { ...SESION_DE_PRUEBA, tokenRenovacion: undefined }],
    ['con un rol desconocido', { ...SESION_DE_PRUEBA, usuario: { ...SESION_DE_PRUEBA.usuario, rol: 'ADMIN' } }],
    ['sin usuario', { ...SESION_DE_PRUEBA, usuario: null }],
  ])('descarta una sesión guardada %s', (_caso, valor) => {
    expect(esSesion(valor)).toBe(false);
  });

  it('el acceso vence en la fecha indicada o dentro del margen', () => {
    expect(accesoVencido(SESION_DE_PRUEBA, new Date('2026-11-07T10:14:00-05:00'))).toBe(false);
    expect(accesoVencido(SESION_DE_PRUEBA, new Date('2026-11-07T10:15:00-05:00'))).toBe(true);
    expect(accesoVencido(SESION_DE_PRUEBA, new Date('2026-11-07T10:14:00-05:00'), 120_000)).toBe(true);
  });

  it('una fecha ilegible cuenta como vencida', () => {
    expect(accesoVencido({ ...SESION_DE_PRUEBA, venceAccesoEn: 'x' }, new Date())).toBe(true);
  });

  it('obtiene el primer nombre para el saludo', () => {
    expect(primerNombre({ nombre: '  María   Zambrano ' })).toBe('María');
  });
});

describe('correoVerificado (RF-USU-05)', () => {
  it('es verdadero solo con una fecha; null o ausente cuentan como sin verificar', () => {
    expect(correoVerificado({ correoVerificadoEn: '2026-11-15T09:00:00-05:00' })).toBe(true);
    expect(correoVerificado({ correoVerificadoEn: null })).toBe(false);
    expect(correoVerificado({})).toBe(false);
  });

  it('esUsuario acepta correoVerificadoEn fecha, null o ausente (sesión guardada antes), no otros tipos', () => {
    const base = { ...SESION_DE_PRUEBA.usuario };
    expect(esUsuario({ ...base, correoVerificadoEn: '2026-11-15T09:00:00-05:00' })).toBe(true);
    expect(esUsuario({ ...base, correoVerificadoEn: null })).toBe(true);
    const sinCampo = Object.fromEntries(
      Object.entries(base).filter(([clave]) => clave !== 'correoVerificadoEn'),
    );
    expect(esUsuario(sinCampo)).toBe(true);
    expect(esUsuario({ ...base, correoVerificadoEn: 5 })).toBe(false);
    // D-178: falta en las sesiones guardadas antes; si viene, es booleano.
    expect(esUsuario({ ...base, registradoConGoogle: true })).toBe(true);
    expect(esUsuario({ ...base, registradoConGoogle: 'si' })).toBe(false);
  });
});
describe('D-73: diasParaVerificar', () => {
  const base = { ...SESION_DE_PRUEBA.usuario, correoVerificadoEn: null };
  const AHORA = new Date('2026-12-02T12:00:00.000Z');

  it('cuenta los días que faltan, redondeando hacia arriba', () => {
    expect(diasParaVerificar({ ...base, verificarCorreoAntesDe: '2027-01-01T12:00:00.000Z' }, AHORA)).toBe(30);
    expect(diasParaVerificar({ ...base, verificarCorreoAntesDe: '2026-12-03T00:00:00.000Z' }, AHORA)).toBe(1);
  });

  it('0 si ya venció; null si está verificado o la API no envió el límite', () => {
    expect(diasParaVerificar({ ...base, verificarCorreoAntesDe: '2026-12-01T00:00:00.000Z' }, AHORA)).toBe(0);
    expect(
      diasParaVerificar(
        { ...base, correoVerificadoEn: '2026-11-15T09:00:00-05:00', verificarCorreoAntesDe: null },
        AHORA,
      ),
    ).toBeNull();
    expect(diasParaVerificar(base, AHORA)).toBeNull();
  });
});
