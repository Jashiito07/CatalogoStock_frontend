import { MARCAS_CHATBOT } from '../pruebas/datos-de-prueba';
import { precioPedidoEnTexto } from './precio-pedido';
import { esDespedida, interpretarPregunta, normalizarTexto } from './pregunta';

const leer = (texto: string) => interpretarPregunta(texto, MARCAS_CHATBOT);

describe('interpretarPregunta (F10, D-179)', () => {
  it('separa el producto, la marca y lo que se quiere saber', () => {
    const p = leer('¿Cuánto cuesta el labial mate de Avon?');
    expect(p.tema).toBe('PRODUCTOS');
    expect(p.aspectos).toEqual(['PRECIO']);
    expect(p.terminos).toEqual(['labial', 'mate']);
    expect(p.marcas.map((m) => m.nombre)).toEqual(['Avon']);
  });

  it('ignora tildes, mayúsculas y signos: «L’BEL» es la marca L’Bel', () => {
    expect(normalizarTexto('¡L’BEL, Edición Única!')).toBe('lbel edicion unica');
    expect(leer('que hay de l’bel').marcas.map((m) => m.id)).toEqual(['m-lbel']);
  });

  it.each([
    ['5489', '5489', false],
    ['código 5489', '5489', true],
    ['¿cuánto cuesta el CÓD. 19aa10n?', '19AA10N', true],
    ['perfume 100 ml', null, false],
  ])('«%s» → código %s', (texto, codigo, explicito) => {
    const p = leer(texto);
    expect(p.codigo).toBe(codigo);
    expect(p.codigoExplicito).toBe(explicito);
  });

  it.each([
    ['perfumes hasta $30', 'hasta $30.00'],
    ['labiales de menos de 7,50 dólares', 'de menos de $7.50'],
    ['aretes por debajo de 20', 'de menos de $20.00'],
    ['perfumes de 50 dólares', 'hasta $50.00'],
    ['perfumes a $50', 'hasta $50.00'],
    ['tengo 50 dólares para un perfume', 'hasta $50.00'],
    ['un perfume que no pase de 50', 'hasta $50.00'],
    ['perfumes que no cuesten más de 50', 'hasta $50.00'],
    ['perfumes entre 30 y 50', 'entre $30.00 y $50.00'],
    ['perfumes de 50 a 30 dólares', 'entre $30.00 y $50.00'],
    ['perfumes de más de 40', 'de más de $40.00'],
    ['perfumes desde $40', 'desde $40.00'],
  ])('«%s» → %s', (texto, precio) => {
    const p = leer(texto);
    expect(p.precio && precioPedidoEnTexto(p.precio)).toBe(precio);
    expect(p.terminos).toHaveLength(1);
  });

  it.each(['perfume 50 ml', 'perfume hasta 50 ml', 'jean talla 10', 'crema de 100 g'])(
    '«%s» no habla de un precio',
    (texto) => expect(leer(texto).precio).toBeNull(),
  );

  it.each([
    'confirma mi pago',
    'ya hice la transferencia',
    '¿cómo va mi pedido?',
    '¿me confirmas la compra?',
  ])('RN-14: «%s» es de pagos o pedidos', (texto) => expect(leer(texto).tema).toBe('PAGO_O_PEDIDO'));

  it.each([
    ['hola', 'SALUDO'],
    ['Hola, ¿tienes labiales?', 'PRODUCTOS'],
    ['muchas gracias', 'GRACIAS'],
    ['¿Qué puedes hacer?', 'AYUDA'],
  ])('«%s» → %s', (texto, tema) => expect(leer(texto).tema).toBe(tema));

  it.each(['chao', 'Chaooo', '¡Adiós!', 'salir', 'ok gracias, chao', 'Hasta luego', 'quiero salir'])(
    'D-186: «%s» es una despedida',
    (texto) => expect(esDespedida(texto)).toBe(true),
  );

  it.each(['salir de mi cuenta', 'hola', 'gracias', 'crema para salir', '¿cómo salgo?'])(
    '«%s» no cierra el chat',
    (texto) => expect(esDespedida(texto)).toBe(false),
  );

  it.each([
    'Para que sirve la app',
    '¿Cómo sirve la app?',
    '¿Cómo funciona la aplicación?',
    '¿Qué es CatálogoStock?',
    'para qué sirve esto',
  ])('D-186: «%s» explica la app', (texto) =>
    expect(leer(texto).guia?.parrafos[0]).toContain('CatálogoStock es la tienda de tu vendedor'),
  );

  it('«para qué sirve» un producto no explica la app', () => {
    expect(leer('para qué sirve la crema de manos').guia).toBeNull();
  });

  it('reconoce que pide reservar o asegurar existencias futuras (RN-14)', () => {
    const p = leer('¿Me garantizas que mañana habrá labial?');
    expect(p.pideGarantia).toBe(true);
    expect(p.terminos).toEqual(['labial']);
  });

  it('«lápiz labial» y «pintalabios» son labiales', () => {
    expect(leer('lápiz labial rojo').terminos).toEqual(['labial', 'rojo']);
    expect(leer('un pintalabios').terminos).toEqual(['labial']);
  });
});
