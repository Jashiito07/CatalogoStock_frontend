import { Dinero } from '../../compartido/dominio/dinero';
import {
  construirLineas,
  idsSinCatalogo,
  ItemCarrito,
  limitarCantidad,
  ProductoEnCatalogo,
  resumir,
  textoNoDisponible,
} from './carrito';

function item(productoId: string, precio: string, cantidad = 1): ItemCarrito {
  return {
    productoId,
    nombre: `Producto ${productoId}`,
    marcaId: 'm1',
    marcaNombre: 'Yanbal',
    precio: Dinero.desdeTexto(precio),
    cantidad,
    agregadoEn: '2026-12-05T10:00:00.000Z',
  };
}

function enCatalogo(id: string, precio: string): [string, ProductoEnCatalogo] {
  return [id, { id, precio: Dinero.desdeTexto(precio), imagenUrl: null }];
}

describe('carrito: dominio (F5)', () => {
  it('D-87: la cantidad queda entre 1 y 99 y es entera', () => {
    expect(limitarCantidad(0)).toBe(1);
    expect(limitarCantidad(-5)).toBe(1);
    expect(limitarCantidad(3.7)).toBe(3);
    expect(limitarCantidad(150)).toBe(99);
    expect(limitarCantidad(Number.NaN)).toBe(1);
  });

  it('CA-13: el subtotal es exacto con centavos (0.10 × 3 + 19.99 × 2 = 40.28)', () => {
    const catalogo = new Map([enCatalogo('a', '0.10'), enCatalogo('b', '19.99')]);
    const lineas = construirLineas([item('a', '0.10', 3), item('b', '19.99', 2)], catalogo);

    const resumen = resumir(lineas);

    expect(resumen.subtotal.aTexto()).toBe('40.28');
    expect(resumen.unidades).toBe(5);
    expect(lineas.map((l) => l.total.aTexto())).toEqual(['0.30', '39.98']);
  });

  it('D-86: usa el precio actual del catálogo y avisa el anterior si cambió', () => {
    const catalogo = new Map([enCatalogo('a', '12.00'), enCatalogo('b', '5.00')]);
    const [cambio, igual] = construirLineas([item('a', '10.00', 2), item('b', '5.00')], catalogo);

    expect(cambio?.precioActual.aTexto()).toBe('12.00');
    expect(cambio?.precioAnterior?.aTexto()).toBe('10.00');
    expect(cambio?.total.aTexto()).toBe('24.00');
    expect(igual?.precioAnterior).toBeNull();
    expect(resumir([cambio!, igual!]).hayCambiosDePrecio).toBe(true);
  });

  it('D-88: un producto fuera del catálogo no suma ni cuenta en el contador', () => {
    const catalogo = new Map([enCatalogo('a', '10.00')]);
    const remotos = new Map([['b', { disponibilidad: 'AGOTADO' as const, fechaReposicion: null }]]);
    const lineas = construirLineas([item('a', '10.00'), item('b', '8.00', 4)], catalogo, remotos);

    const resumen = resumir(lineas);

    expect(lineas[1]).toMatchObject({ disponible: false, remoto: { disponibilidad: 'AGOTADO' } });
    expect(lineas[1]?.total.esCero()).toBe(true);
    expect(resumen).toMatchObject({ unidades: 1, hayNoDisponibles: true });
    expect(resumen.subtotal.aTexto()).toBe('10.00');
    expect(idsSinCatalogo([item('a', '1'), item('b', '1'), item('b', '1')], catalogo)).toEqual(['b']);
  });

  it('CA-09: el aviso incluye la fecha de reposición en formato dd/mm/aaaa', () => {
    expect(textoNoDisponible({ disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' })).toBe(
      'No disponible por ahora. Vuelve aprox. el 20/12/2026.',
    );
    expect(textoNoDisponible({ disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: null })).toContain(
      'ya pidió más unidades',
    );
    expect(textoNoDisponible({ disponibilidad: 'AGOTADO', fechaReposicion: null })).toBe('No disponible por ahora.');
    expect(textoNoDisponible(null)).toBe('No disponible por ahora.');
    expect(textoNoDisponible({ disponibilidad: 'DISPONIBLE', fechaReposicion: null })).toContain('Actualiza el catálogo');
  });
});
