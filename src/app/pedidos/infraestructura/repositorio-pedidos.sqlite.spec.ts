import { vi } from 'vitest';

import { BaseDatosLocal, SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { nuevoPedido } from '../dominio/pedido';
import { aJson, desdeJson, RepositorioPedidosSqlite } from './repositorio-pedidos.sqlite';

const { pedido, solicitud } = nuevoPedido(
  '6f1c8e2a-1b2c-4d3e-8f90-000000000001',
  [{ tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['2037'], nombre: 'Ohm Now Parfum', cantidad: 1, precio: Dinero.desdeTexto('39.00') }],
  null,
  new Date('2026-12-08T15:00:00.000Z'),
);

describe('RepositorioPedidosSqlite (migración 007, RNF-08)', () => {
  it('guarda el pedido como JSON con dinero exacto y lo lee igual', () => {
    const leido = desdeJson(aJson(pedido), 'PENDIENTE', 'Sin conexión');
    expect(leido.total.aTexto()).toBe('39.00');
    expect(leido.lineas[0]?.precioUnitario?.aTexto()).toBe('39.00');
    expect(leido).toMatchObject({ envio: 'PENDIENTE', errorEnvio: 'Sin conexión' });
  });

  it('el pedido nuevo entra a la cola con su solicitud; marcarlo enviado deja una sola fila', async () => {
    const ejecutar = vi.fn(async () => ({ cambios: 1, ultimoId: null }));
    const transacciones: SentenciaSql[][] = [];
    const base: BaseDatosLocal = {
      iniciar: async () => undefined,
      ejecutar,
      consultar: (async () => []) as BaseDatosLocal['consultar'],
      ejecutarTransaccion: async (s) => {
        transacciones.push([...s]);
      },
    };
    const repositorio = new RepositorioPedidosSqlite(base, () => new Date('2026-12-08T15:00:00.000Z'));

    await repositorio.guardarNuevo('ana', pedido, solicitud);
    const [sql, parametros] = (ejecutar.mock.calls[0] ?? []) as unknown as [string, unknown[]];
    expect(sql).toContain('INSERT INTO pedidos_locales');
    expect(parametros.slice(0, 3)).toEqual(['ana', pedido.clave, 'PENDIENTE']);
    expect(JSON.parse(parametros[3] as string)).toMatchObject({ idCambio: pedido.clave });

    await repositorio.marcarEnviado('ana', pedido.clave, { ...pedido, idServidor: 'srv-1', envio: 'ENVIADO' });
    expect(transacciones[0]?.map((t) => t.sql.split(' ')[0])).toEqual(['DELETE', 'UPDATE']);
  });

  it('FID: guarda el premio y el descuento; un pedido guardado antes del programa queda sin premio', () => {
    const viejo = JSON.parse(aJson(pedido)) as Record<string, unknown>;
    delete viejo['premioFidelidad'];
    delete viejo['descuentoFidelidad'];
    const leido = desdeJson(JSON.stringify(viejo), 'ENVIADO', null);
    expect(leido.premioFidelidad).toBe(false);
    expect(leido.descuentoFidelidad.aTexto()).toBe('0.00');

    const conPremio = desdeJson(
      aJson({ ...pedido, premioFidelidad: true, descuentoFidelidad: Dinero.desdeTexto('6.25') }),
      'ENVIADO',
      null,
    );
    expect([conPremio.premioFidelidad, conPremio.descuentoFidelidad.aTexto()]).toEqual([true, '6.25']);
  });

  it('D-137: guarda la promoción; un pedido guardado antes de ella queda en 0', () => {
    const viejo = JSON.parse(aJson(pedido)) as Record<string, unknown>;
    delete viejo['descuentoPromociones'];
    expect(desdeJson(JSON.stringify(viejo), 'ENVIADO', null).descuentoPromociones.aTexto()).toBe('0.00');
    const conPromo = desdeJson(aJson({ ...pedido, descuentoPromociones: Dinero.desdeTexto('2.50') }), 'ENVIADO', null);
    expect(conPromo.descuentoPromociones.aTexto()).toBe('2.50');
  });
});
