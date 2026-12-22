import { interpretarPregunta } from './pregunta';

const MARCAS = [{ id: 'm-yanbal', nombre: 'Yanbal' }];
const guia = (texto: string) => interpretarPregunta(texto, MARCAS).guia;

describe('guías para usar la app (D-180)', () => {
  it.each([
    ['¿Cómo hago mi pedido?', 'Crear pedido'],
    ['cómo compro un perfume', 'Crear pedido'],
    ['¿Cómo pago?', 'Pagar por transferencia'],
    ['no sé cómo subir el comprobante', 'Enviar comprobante'],
    ['necesito ayuda con el pago', 'Pagar por transferencia'],
    ['¿puedo pagar con tarjeta?', 'transferencia bancaria'],
    ['¿Cómo me lo entregan?', 'coordinas con tu vendedor'],
    ['¿cuándo llega mi pedido?', 'coordinas con tu vendedor'],
    ['quiero cancelar mi pedido', 'Cancelar pedido'],
    ['olvidé mi contraseña', 'Cambiar mi clave'],
    ['¿qué es por encargo?', 'Agregar por código'],
    ['cambiar mi número de celular', 'Editar'],
    ['¿cómo elimino mi cuenta?', 'Eliminar mi cuenta'],
    ['cómo funciona el 2x1', 'Desct. por promociones'],
    ['¿cómo quito un producto del carrito?', 'Quitar'],
    ['¿dónde veo la revista?', 'Ver revista'],
    ['Lo estoy pensando', 'tu carrito sigue guardado'],
    ['necesito asesoría', 'escríbele a tu vendedor'],
    ['¿aceptan efectivo?', 'Pagar en efectivo al recibir'],
    ['¿hacen envíos a Manta?', 'coordinas con tu vendedor'],
    ['sí, necesito ayuda para comprar', 'Crear pedido'],
    ['tengo un problema', 'dime cuál'],
    ['¿cómo uso la app?', 'dime cuál'],
    ['Quiero hablar con mi vendedor', 'escríbele a tu vendedor'],
  ])('«%s» explica «%s»', (texto, pasos) => {
    expect(guia(texto)?.parrafos.join(' ')).toContain(pasos);
  });

  it.each([
    'quiero comprar un perfume',
    'quiero perfumes por encargo',
    '¿Cuánto cuesta el labial?',
    '¿Cuándo llega el cielo?',
    '¿Cómo es el perfume Cielo?',
    '¿Tienes entrega inmediata?',
    'quiero un set de regalo',
    'Confirma mi pago',
    '¿Ya confirmaron mi pedido?',
  ])('«%s» no es una pregunta sobre el uso de la app', (texto) => expect(guia(texto)).toBeNull());
});
