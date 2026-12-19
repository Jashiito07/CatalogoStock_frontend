import { Dinero } from '../../compartido/dominio/dinero';
import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { LineaParaPedir, lineasPorDecidir } from '../dominio/pedido';
import { crearApiPedidosFalsa, RepositorioPedidosEnMemoria } from '../pruebas/dobles';
import { ErrorCancelacion, ErrorModificacion, GestionPedidos } from './gestion-pedidos';
import { CarritoParaPedidos } from './puertos/pedidos.puertos';

const USUARIO = 'cliente-1';
const PRODUCTO = '0b5b6f0e-aaaa-4c4c-9a9a-000000000001';
const CATALOGO = '0b5b6f0e-bbbb-4c4c-9a9a-000000000002';

const LINEAS: LineaParaPedir[] = [
  { tipo: 'INMEDIATA', productoId: PRODUCTO, nombre: 'Crema hidratante', cantidad: 2, precio: Dinero.desdeTexto('12.50') },
  { tipo: 'ENCARGO', catalogoId: CATALOGO, codigos: ['4683', '5104'], nombre: 'Set: Rímel + Delineador', cantidad: 1, precio: Dinero.desdeTexto('19.50') },
];

describe('GestionPedidos (F6: RN-06, CA-16, CA-17, CA-18, RNF-07, D-115)', () => {
  let repositorio: RepositorioPedidosEnMemoria;
  let api: ReturnType<typeof crearApiPedidosFalsa>;
  let conectividad: ConectividadFalsa;
  let carrito: CarritoParaPedidos & { quitarPedidas: ReturnType<typeof vi.fn> };
  let gestion: GestionPedidos;

  beforeEach(() => {
    repositorio = new RepositorioPedidosEnMemoria();
    api = crearApiPedidosFalsa();
    conectividad = new ConectividadFalsa(false);
    carrito = { lineasParaPedir: vi.fn(async () => LINEAS), quitarPedidas: vi.fn(async () => undefined) };
    let n = 0;
    gestion = new GestionPedidos(
      repositorio,
      api,
      carrito,
      conectividad,
      () => `6f1c8e2a-1b2c-4d3e-8f90-${String(++n).padStart(12, '0')}`,
      () => new Date('2026-12-08T15:00:00.000Z'),
    );
  });

  it('CA-16: sin conexión el pedido queda en Pendiente de sincronización y sale del carrito', async () => {
    const pedido = await gestion.crearDesdeCarrito(USUARIO, '  Lo recojo el viernes ');

    expect(pedido).toMatchObject({ estado: 'PENDIENTE_SINCRONIZACION', envio: 'PENDIENTE', numero: null, nota: 'Lo recojo el viernes' });
    // D-137: 44.50 menos la promoción estimada (20 % de la 2.ª Crema).
    expect(pedido.total.aTexto()).toBe('42.00');
    expect(carrito.quitarPedidas).toHaveBeenCalledWith(USUARIO, LINEAS);
    expect(await gestion.sincronizar(USUARIO)).toEqual({ enviados: 0, rechazados: 0, pendientes: 1 });
    expect(api.crear).not.toHaveBeenCalled();
    const [enCola] = await repositorio.pendientes(USUARIO);
    expect(enCola?.solicitud.lineas).toEqual([
      { tipo: 'INMEDIATA', productoId: PRODUCTO, cantidad: 2, precioVisto: '12.50' },
      { tipo: 'ENCARGO', catalogoId: CATALOGO, codigos: ['4683', '5104'], cantidad: 1, precioVisto: '19.50' },
    ]);
  });

  it('CA-17 / CA-18: al volver la conexión se envía solo y queda la copia oficial del servidor', async () => {
    const pedido = await gestion.crearDesdeCarrito(USUARIO, '');
    conectividad.conectado = true;

    expect(await gestion.sincronizar(USUARIO)).toEqual({ enviados: 1, rechazados: 0, pendientes: 0 });
    const [enviado] = await gestion.listar(USUARIO);
    expect(enviado).toMatchObject({ clave: pedido.clave, numero: 'P-000001', estado: 'RECIBIDO', envio: 'ENVIADO' });
    expect(await repositorio.pendientes(USUARIO)).toEqual([]);
  });

  it('RNF-07: reenviar el mismo pedido no lo duplica (mismo idCambio)', async () => {
    await gestion.crearDesdeCarrito(USUARIO, '');
    conectividad.conectado = true;
    const [{ solicitud }] = await repositorio.pendientes(USUARIO);
    await api.crear(solicitud);
    await gestion.sincronizar(USUARIO);

    expect(api.recibidos).toHaveLength(1);
    expect(await gestion.listar(USUARIO)).toHaveLength(1);
  });

  it('si el servidor no responde, sigue en la cola con el error; si rechaza los datos, sale de la cola', async () => {
    const primero = await gestion.crearDesdeCarrito(USUARIO, '');
    conectividad.conectado = true;
    api.crear.mockRejectedValueOnce(new ErrorSinConexion());
    expect(await gestion.sincronizar(USUARIO)).toMatchObject({ enviados: 0, pendientes: 1 });
    expect((await gestion.buscar(USUARIO, primero.clave))?.errorEnvio).toBe('Sin conexión con el servidor.');

    api.crear.mockRejectedValueOnce(new ErrorApi(400, 'DATOS_INVALIDOS', 'El pedido debe tener de 1 a 50 productos.'));
    expect(await gestion.sincronizar(USUARIO)).toMatchObject({ rechazados: 1, pendientes: 0 });
    expect(await gestion.buscar(USUARIO, primero.clave)).toMatchObject({
      envio: 'RECHAZADO',
      errorEnvio: 'El pedido debe tener de 1 a 50 productos.',
    });
  });

  it('CA-18: trae también los pedidos hechos en otro dispositivo', async () => {
    conectividad.conectado = true;
    await api.crear({ idCambio: 'otro', creadoEnDispositivo: '2026-12-07T10:00:00.000Z', lineas: [{ tipo: 'INMEDIATA', productoId: PRODUCTO, cantidad: 1, precioVisto: '12.50' }] });

    await gestion.sincronizar(USUARIO);
    expect((await gestion.listar(USUARIO)).map((p) => p.numero)).toEqual(['P-000001']);
  });

  it('D-115: un pedido sin enviar se cancela en el celular y no se manda', async () => {
    const pedido = await gestion.crearDesdeCarrito(USUARIO, '');

    expect(await gestion.cancelar(USUARIO, pedido.clave, '')).toBeNull();
    expect(await gestion.listar(USUARIO)).toEqual([]);
    conectividad.conectado = true;
    await gestion.sincronizar(USUARIO);
    expect(api.crear).not.toHaveBeenCalled();
  });

  it('D-115: uno ya recibido se cancela en el servidor y requiere conexión; Cancelado no se vuelve a cancelar', async () => {
    const pedido = await gestion.crearDesdeCarrito(USUARIO, '');
    conectividad.conectado = true;
    await gestion.sincronizar(USUARIO);

    conectividad.conectado = false;
    await expect(gestion.cancelar(USUARIO, pedido.clave, '')).rejects.toThrow(ErrorCancelacion);

    conectividad.conectado = true;
    const cancelado = await gestion.cancelar(USUARIO, pedido.clave, 'Ya no lo necesito');
    expect(cancelado).toMatchObject({ estado: 'CANCELADO', clave: pedido.clave });
    expect(api.cancelar).toHaveBeenCalledWith(expect.any(String), expect.any(String), 'Ya no lo necesito');
    await expect(gestion.cancelar(USUARIO, pedido.clave, '')).rejects.toThrow('ya no se puede cancelar');
  });

  it('D-147: una línea sin stock ya revisada se decide antes de pagar; quitarla baja el total', async () => {
    const pedido = await gestion.crearDesdeCarrito(USUARIO, '');
    conectividad.conectado = true;
    await gestion.sincronizar(USUARIO);
    // El Vendedor resolvió la revisión pero la Crema sigue sin stock.
    const [enviado] = api.recibidos;
    if (!enviado) throw new Error('sin pedido');
    api.recibidos.splice(0, 1, {
      ...enviado,
      enRevision: false,
      notaRevision: 'Llega el 20',
      lineas: enviado.lineas.map((l) => (l.tipo === 'INMEDIATA' ? { ...l, senal: 'SIN_STOCK' as const } : l)),
    });
    await gestion.sincronizar(USUARIO);
    const sincronizado = (await gestion.listar(USUARIO))[0];
    if (!sincronizado) throw new Error('sin pedido local');
    const [sinStock] = lineasPorDecidir(sincronizado);
    expect(sinStock?.nombre).toBe(enviado.lineas[0]?.nombre);

    conectividad.conectado = false;
    await expect(gestion.quitarLinea(USUARIO, pedido.clave, sinStock?.id ?? '')).rejects.toThrow(ErrorModificacion);
    conectividad.conectado = true;
    const actualizado = await gestion.quitarLinea(USUARIO, pedido.clave, sinStock?.id ?? '');
    expect(actualizado.lineas.map((l) => l.tipo)).toEqual(['ENCARGO']);
    expect(actualizado.total.aTexto()).toBe('19.50');
    expect(lineasPorDecidir(actualizado)).toEqual([]);
    // La única línea que queda no se quita: se cancela el pedido.
    await expect(gestion.quitarLinea(USUARIO, pedido.clave, actualizado.lineas[0]?.id ?? '')).rejects.toThrow('único producto');
  });

  it('sin productos disponibles no se crea el pedido', async () => {
    carrito.lineasParaPedir = vi.fn(async () => []);
    await expect(gestion.crearDesdeCarrito(USUARIO, '')).rejects.toThrow('no tiene productos disponibles');
    expect(await gestion.listar(USUARIO)).toEqual([]);
  });
});
