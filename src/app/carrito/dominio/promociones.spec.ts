import { Dinero } from '../../compartido/dominio/dinero';
import { descuentoPromocion, descuentoPromociones, ejemploPromocion, porcentajePromocion } from './promociones';

const precio = (texto: string) => Dinero.desdeTexto(texto);

describe('Promoción por productos iguales (D-137)', () => {
  it('stock 20 %, revista 10 % y revista 2x1 o SET 5 %', () => {
    expect(porcentajePromocion('STOCK')).toBe(20);
    expect(porcentajePromocion('REVISTA')).toBe(10);
    expect(porcentajePromocion('REVISTA_OFERTA')).toBe(5);
  });

  it('con 1 unidad no hay descuento; con 2, la segunda lleva el porcentaje', () => {
    expect(descuentoPromocion({ precio: precio('12.50'), cantidad: 1, origen: 'STOCK' }).aTexto()).toBe('0.00');
    expect(descuentoPromocion({ precio: precio('12.50'), cantidad: 2, origen: 'STOCK' }).aTexto()).toBe('2.50');
  });

  it('una de cada par: con 3 se descuenta 1 y con 4 se descuentan 2', () => {
    expect(descuentoPromocion({ precio: precio('19.50'), cantidad: 3, origen: 'REVISTA' }).aTexto()).toBe('1.95');
    expect(descuentoPromocion({ precio: precio('19.50'), cantidad: 4, origen: 'REVISTA' }).aTexto()).toBe('3.90');
    expect(descuentoPromocion({ precio: precio('44.50'), cantidad: 2, origen: 'REVISTA_OFERTA' }).aTexto()).toBe('2.23');
  });

  it('suma las líneas del carrito (solo entre productos iguales de cada línea)', () => {
    const total = descuentoPromociones([
      { precio: precio('10.00'), cantidad: 2, origen: 'STOCK' },
      { precio: precio('20.00'), cantidad: 1, origen: 'REVISTA' },
      { precio: precio('30.00'), cantidad: 2, origen: 'REVISTA' },
    ]);
    expect(total.aTexto()).toBe('5.00');
  });

  it('el ejemplo muestra 1 y 2 unidades con y sin la promoción', () => {
    const ejemplo = ejemploPromocion(precio('10.00'), 'STOCK');
    expect(ejemplo.porcentaje).toBe(20);
    expect(ejemplo.dosUnidades.aTexto()).toBe('20.00');
    expect(ejemplo.dosConPromocion.aTexto()).toBe('18.00');
    expect(ejemplo.descuentoDos.aTexto()).toBe('2.00');
  });
});
