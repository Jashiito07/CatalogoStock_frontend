import { Dinero } from '../../compartido/dominio/dinero';
import { pedidoServidor } from '../pruebas/dobles';
import { desdeServidor, esCancelable, esPedidoServidor, limpiarNota, nuevoPedido } from './pedido';

const ID = '6f1c8e2a-1b2c-4d3e-8f90-000000000001';

describe('Pedido en la app (F6, D-95, D-117)', () => {
  const { pedido, solicitud } = nuevoPedido(
    ID,
    [
      { tipo: 'INMEDIATA', productoId: 'p1', nombre: 'Crema', cantidad: 2, precio: Dinero.desdeTexto('12.50') },
      { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['2037'], nombre: 'Ohm Now Parfum', cantidad: 1, precio: Dinero.desdeTexto('39.00') },
    ],
    'Lo recojo',
    new Date('2026-12-08T15:00:00.000Z'),
  );

  it('RN-06: nace en Pendiente de sincronización con el subtotal de cada sección', () => {
    expect(pedido).toMatchObject({ clave: ID, estado: 'PENDIENTE_SINCRONIZACION', envio: 'PENDIENTE' });
    expect([pedido.subtotalInmediata.aTexto(), pedido.subtotalEncargo.aTexto(), pedido.total.aTexto()]).toEqual([
      '25.00',
      '39.00',
      '64.00',
    ]);
    expect(solicitud).toMatchObject({ idCambio: ID, nota: 'Lo recojo', creadoEnDispositivo: '2026-12-08T15:00:00.000Z' });
    expect(() => nuevoPedido(ID, [], null, new Date())).toThrow('no tiene productos disponibles');
  });

  it('D-117: la nota se limpia y se corta en 300; vacía no se envía', () => {
    expect(limpiarNota('   ')).toBeNull();
    expect(limpiarNota(' a   b ')).toBe('a b');
    expect(limpiarNota('x'.repeat(400))).toHaveLength(300);
    expect(nuevoPedido(ID, [{ tipo: 'INMEDIATA', productoId: 'p', nombre: 'n', cantidad: 1, precio: Dinero.desdeTexto('1') }], null, new Date()).solicitud).not.toHaveProperty('nota');
  });

  it('CA-18: la copia del servidor reemplaza a la local; se valida antes de usarla', () => {
    const servidor = pedidoServidor(solicitud, { enRevision: true });
    expect(esPedidoServidor(servidor)).toBe(true);
    expect(esPedidoServidor({ ...servidor, estado: 'INVENTADO' })).toBe(false);
    expect(esPedidoServidor({ ...servidor, total: 64 })).toBe(false);
    const oficial = desdeServidor(servidor, ID);
    expect(oficial).toMatchObject({ clave: ID, numero: 'P-000001', estado: 'RECIBIDO', envio: 'ENVIADO', enRevision: true });
    expect(oficial.total.aTexto()).toBe('64.00');
  });

  it('PA-04: Entregado y Cancelado no se cancelan', () => {
    expect(esCancelable('RECIBIDO')).toBe(true);
    expect(esCancelable('ENTREGADO')).toBe(false);
    expect(esCancelable('CANCELADO')).toBe(false);
  });
});
