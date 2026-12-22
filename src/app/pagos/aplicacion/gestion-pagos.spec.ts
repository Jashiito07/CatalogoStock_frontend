import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { ApiPagosFalsa, ID_PEDIDO } from '../pruebas/dobles';
import { ErrorPago, GestionPagos, MENSAJE_ERROR_PAGO, MENSAJE_SIN_CONEXION, mensajeDeErrorDePago } from './gestion-pagos';

const DATOS = {
  monto: '25.00',
  fecha: '2026-12-08',
  referencia: 'REF-1',
  comprobante: new Blob(['x'], { type: 'image/jpeg' }),
  nombreComprobante: 'foto.jpg',
};

describe('GestionPagos (F7, RF-PAG-01 a RF-PAG-05)', () => {
  let api: ApiPagosFalsa;
  let conectividad: ConectividadFalsa;
  let gestion: GestionPagos;
  let n: number;

  beforeEach(() => {
    api = new ApiPagosFalsa();
    conectividad = new ConectividadFalsa(true);
    n = 0;
    gestion = new GestionPagos(api, conectividad, () => `id-${++n}`);
  });

  it('pagar requiere conexión (AGENTS: subir comprobantes)', async () => {
    conectividad.conectado = false;
    await expect(gestion.elegirTransferencia(ID_PEDIDO)).rejects.toThrow(MENSAJE_SIN_CONEXION);
    await expect(gestion.registrar(ID_PEDIDO, DATOS)).rejects.toBeInstanceOf(ErrorPago);
    expect(api.llamadas).toHaveLength(0);
  });

  it('CA-24: elegir transferencia devuelve las cuentas del Vendedor con un UUID nuevo', async () => {
    expect(await gestion.elegirTransferencia(ID_PEDIDO)).toHaveLength(1);
    expect(api.llamadas[0]).toMatchObject({ metodo: 'elegir', idPedido: ID_PEDIDO, idCambio: 'id-1' });
  });

  it('RNF-07: un reintento tras un fallo de red reutiliza el mismo UUID; tras el éxito se usa otro', async () => {
    api.error = new ErrorSinConexion();
    await expect(gestion.registrar(ID_PEDIDO, DATOS)).rejects.toBeInstanceOf(ErrorSinConexion);
    api.error = null;
    await gestion.registrar(ID_PEDIDO, DATOS);
    await gestion.registrar(ID_PEDIDO, DATOS);
    expect(api.llamadas.map((l) => l.idCambio)).toEqual(['id-1', 'id-1', 'id-2']);
  });

  it('D-191: pedir efectivo reutiliza el UUID si falló la red (RNF-07)', async () => {
    api.error = new ErrorSinConexion();
    await expect(gestion.elegirEfectivo(ID_PEDIDO)).rejects.toBeInstanceOf(ErrorSinConexion);
    api.error = null;
    await gestion.elegirEfectivo(ID_PEDIDO);
    expect(api.llamadas.map((l) => [l.metodo, l.idCambio])).toEqual([
      ['efectivo', 'id-1'],
      ['efectivo', 'id-1'],
    ]);
  });

  it('D-194: si no se pudo revisar la imagen, no molesta al Cliente', async () => {
    const foto = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    expect(await gestion.revisarComprobante(ID_PEDIDO, foto)).toEqual({ lectura: 'PARECE', repetido: false });
    api.error = new ErrorApi(429, 'DEMASIADAS_SOLICITUDES', 'x');
    expect(await gestion.revisarComprobante(ID_PEDIDO, foto)).toBeNull();
  });

  it('si el servidor rechaza los datos, el próximo intento es otro cambio', async () => {
    api.error = new ErrorApi(400, 'DATOS_INVALIDOS', 'x');
    await expect(gestion.registrar(ID_PEDIDO, DATOS)).rejects.toBeInstanceOf(ErrorApi);
    api.error = null;
    await gestion.registrar(ID_PEDIDO, DATOS);
    expect(api.llamadas.map((l) => l.idCambio)).toEqual(['id-1', 'id-2']);
  });

  it('traduce los errores del contrato a mensajes claros', () => {
    expect(mensajeDeErrorDePago(new ErrorApi(409, 'PEDIDO_EN_REVISION', 'x'))).toContain('cuando responda');
    expect(mensajeDeErrorDePago(new ErrorApi(409, 'SIN_CUENTAS_BANCARIAS', 'x'))).toContain('Escríbele');
    expect(mensajeDeErrorDePago(new ErrorApi(415, 'TIPO_NO_ADMITIDO', 'x'))).toContain('JPG o PNG');
    expect(
      mensajeDeErrorDePago(
        new ErrorApi(400, 'DATOS_INVALIDOS', 'x', { errores: [{ campo: 'fecha', errores: ['La fecha no puede ser futura.'] }] }),
      ),
    ).toBe('La fecha no puede ser futura.');
    expect(mensajeDeErrorDePago(new ErrorSinConexion())).toBe(MENSAJE_SIN_CONEXION);
    expect(mensajeDeErrorDePago(new Error('x'))).toBe(MENSAJE_ERROR_PAGO);
  });
});
