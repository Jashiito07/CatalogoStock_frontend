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
      '62.75',
    ]);
    // D-137: la promoción estimada del carrito (10 % de la 2.ª Crema) hasta que responda el servidor.
    expect(pedido.descuentoPromociones.aTexto()).toBe('1.25');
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

  it('D-182 / D-184: el servidor puede traer regalo y destinatario; mal formados se rechazan', () => {
    const base = pedidoServidor(solicitud);
    const destinatario = { nombre: 'María', telefono: '+593991234567', ciudad: 'Manta' };
    const servidor = { ...base, destinatario, lineas: base.lineas.map((l) => ({ ...l, regalo: 'Jabón' })) };
    expect(esPedidoServidor(servidor)).toBe(true);
    expect(desdeServidor(servidor, ID)).toMatchObject({ destinatario, lineas: [{ regalo: 'Jabón' }, {}] });
    expect(esPedidoServidor({ ...base, destinatario: { nombre: 'María' } })).toBe(false);
    expect(desdeServidor(base, ID).destinatario).toBeNull();
  });

  it('D-137: el pedido local estima la promoción como el carrito (revista 5 %, 2x1 o SET 2 %)', () => {
    const precio = Dinero.desdeTexto('20.00');
    const { pedido: local } = nuevoPedido(
      ID,
      [
        { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['1'], nombre: 'Revista', cantidad: 2, precio },
        { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['2'], nombre: '2x1', cantidad: 2, precio, dosPorUno: true },
        { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['3', '4'], nombre: 'SET', cantidad: 3, precio },
      ],
      null,
      new Date(),
    );
    // 5 % de 20 + 2 % de 20 + 2 % de 20 (solo la 2.ª unidad).
    expect(local.descuentoPromociones.aTexto()).toBe('1.80');
    expect(local.total.aTexto()).toBe('138.20');
  });

  it('PA-04: Entregado y Cancelado no se cancelan', () => {
    expect(esCancelable('RECIBIDO')).toBe(true);
    expect(esCancelable('ENTREGADO')).toBe(false);
    expect(esCancelable('CANCELADO')).toBe(false);
  });

  describe('premio de fidelidad (FID, D-99, D-100)', () => {
    it('al pedir con el premio, la solicitud lo pide y el pedido lo marca; el descuento lo pone el servidor', () => {
      const conPremio = nuevoPedido(
        ID,
        [{ tipo: 'INMEDIATA', productoId: 'p1', nombre: 'Crema', cantidad: 2, precio: Dinero.desdeTexto('12.50') }],
        null,
        new Date('2026-12-12T15:00:00.000Z'),
        true,
      );
      expect(conPremio.solicitud.usarPremio).toBe(true);
      expect(conPremio.pedido.premioFidelidad).toBe(true);
      expect(conPremio.pedido.descuentoFidelidad.aTexto()).toBe('0.00');
      expect(solicitud.usarPremio).toBeUndefined();
      expect(pedido.premioFidelidad).toBe(false);
    });

    it('la copia del servidor trae el descuento; un servidor anterior sin esos datos se acepta igual', () => {
      const servidor = pedidoServidor(solicitud, { premioFidelidad: true, descuentoFidelidad: '6.25', total: '57.75' });
      expect(esPedidoServidor(servidor)).toBe(true);
      const oficial = desdeServidor(servidor, ID);
      expect([oficial.premioFidelidad, oficial.descuentoFidelidad.aTexto(), oficial.total.aTexto()]).toEqual([
        true,
        '6.25',
        '57.75',
      ]);

      const anterior: Record<string, unknown> = { ...servidor };
      delete anterior['premioFidelidad'];
      delete anterior['descuentoFidelidad'];
      expect(esPedidoServidor(anterior)).toBe(true);
      expect(desdeServidor(anterior as unknown as typeof servidor, ID)).toMatchObject({ premioFidelidad: false });
      expect(esPedidoServidor({ ...servidor, descuentoFidelidad: 6.25 })).toBe(false);
      expect(esPedidoServidor({ ...servidor, premioFidelidad: 'si' })).toBe(false);
    });

    it('D-137: la copia del servidor trae la promoción; un servidor anterior sin ella queda en 0', () => {
      const servidor = pedidoServidor(solicitud, { descuentoPromociones: '2.50', total: '61.50' });
      expect(esPedidoServidor(servidor)).toBe(true);
      expect(desdeServidor(servidor, ID).descuentoPromociones.aTexto()).toBe('2.50');
      const anterior: Record<string, unknown> = { ...servidor };
      delete anterior['descuentoPromociones'];
      expect(desdeServidor(anterior as unknown as typeof servidor, ID).descuentoPromociones.aTexto()).toBe('0.00');
      expect(esPedidoServidor({ ...servidor, descuentoPromociones: 2.5 })).toBe(false);
    });
  });
});
