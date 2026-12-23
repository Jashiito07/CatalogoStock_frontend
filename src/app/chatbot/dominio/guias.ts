import type { AccionChat } from './respuesta';

/**
 * Ayuda para usar la app (D-180): pasos fijos que copian los nombres reales de las pantallas y los
 * botones. Si cambia un botón, se cambia aquí. Recibe la pregunta sin tildes y en minúsculas.
 */
export interface Guia {
  readonly parrafos: readonly string[];
  readonly acciones: readonly AccionChat[];
}

/** Pide saber cómo se hace algo; «quiero perfumes por encargo» es una búsqueda, no una guía. */
const PIDE_AYUDA =
  /\b(como|donde|ayuda\w*|explica\w*|pasos|puedo|se puede|aceptan|hacen|quiero (pagar|hacer|crear|enviar)|no se|no me deja|no entiendo|que es|que son|que significa|que pasa|cuando|cuanto (demora|tarda))\b/;
/** «Confirma mi pago» no es una guía (RN-14). */
const PIDE_CONFIRMACION = /\bconfirm\w*\b/;

interface Tramite extends Guia {
  readonly forma: RegExp;
  /** Se entiende aunque no diga «cómo» o «ayuda». */
  readonly directo?: boolean;
}

const TRAMITES: readonly Tramite[] = [
  {
    // D-186: qué es la app, contado con lo que hace de verdad.
    forma:
      /\b(sirve|funciona|trata|hace|hago con|beneficios?|ventajas?) .*\b(app|aplicacion|catalogostock)\b|\bque (es|son) (esta |la |esto de )?(app|aplicacion|catalogostock)\b|\b(app|aplicacion|catalogostock) .*\b(sirve|funciona|trata|hace)\b|^(y )?(para que|como|de que) (sirve|funciona|trata|es)( esto)?$/,
    directo: true,
    parrafos: [
      '🛍️ CatálogoStock es la tienda de tu vendedor en tu celular: ves los catálogos de tus marcas y pides sin salir de casa.',
      '📖 Hojea la revista como si la tuvieras en la mano y toca «Pedir» sobre lo que te guste.',
      '⚡ Mira qué hay en stock para entrega inmediata y qué se pide por encargo.',
      '🛒 Arma tu carrito, crea tu pedido y sigue su estado en «Mis pedidos».',
      '🎁 Junta una ficha por cada pedido entregado: con 5 ganas un premio.',
      '📶 El catálogo descargado, el carrito y yo funcionamos también sin internet.',
      '¿Empezamos? Abre un catálogo o pregúntame «¿Cómo hago un pedido?».',
    ],
    acciones: ['CATALOGOS', 'FIDELIDAD'],
  },
  {
    forma: /\b(cancel|anul)\w+ .*\b(pedido|compra|orden)\b/,
    directo: true,
    parrafos: [
      '1. Abre «Mis pedidos» y toca el pedido.',
      '2. Al final, toca «Cancelar pedido». El botón aparece mientras no esté entregado ni cancelado.',
      'Si ya pagaste, escríbele también a tu vendedor.',
    ],
    acciones: ['PEDIDOS', 'VENDEDOR'],
  },
  {
    forma: /\b(clave|contrasena|password)\b/,
    directo: true,
    parrafos: [
      '1. Entra a «Cuenta» y toca «Cambiar mi clave» (con Google dice «Crear o cambiar mi clave»).',
      '2. Sigue los pasos de la pantalla. Necesitas internet.',
      'Si estás fuera de tu cuenta y no la recuerdas, toca «¿Olvidaste tu clave?» en Iniciar sesión.',
    ],
    acciones: ['CUENTA'],
  },
  {
    forma: /\b(elimin|borr)\w* .*\bcuenta\b/,
    directo: true,
    parrafos: [
      'En «Cuenta», baja hasta «Privacidad y cuenta» y toca «Eliminar mi cuenta».',
      'Antes de confirmar verás qué se elimina y qué se conserva. No se puede deshacer.',
    ],
    acciones: ['CUENTA'],
  },
  {
    forma: /\b(cambi|edit|actualiz|correg|corrij)\w* .*\b(nombre|celular|telefono|correo|datos)\b/,
    directo: true,
    parrafos: [
      'En «Cuenta», junto a «Datos», toca «Editar»: puedes cambiar tu nombre y tu celular. Necesitas internet.',
      'El correo no se puede cambiar, porque es tu usuario para ingresar.',
    ],
    acciones: ['CUENTA'],
  },
  {
    forma: /\b(cerrar|cierro|salir de) (la |mi )?(sesion|cuenta)\b/,
    directo: true,
    parrafos: ['Entra a «Cuenta» y, al final, toca «Cerrar sesión».'],
    acciones: ['CUENTA'],
  },
  {
    forma: /\b(tema|modo) (oscuro|claro|noche)\b/,
    directo: true,
    parrafos: ['En «Cuenta», en «Apariencia», elige el tema: claro, oscuro o automático.'],
    acciones: ['CUENTA'],
  },
  {
    forma:
      /\b(pago|pagos|pagar|pagarte|pagarle|comprobantes?|transferencias?|transferir|tarjeta|efectivo|deposit\w+|cuentas? bancarias?)\b/,
    parrafos: [
      'Puedes pagar por transferencia bancaria, en efectivo al recibir o una parte de cada forma. Se elige después de crear el pedido:',
      '1. En «Mis pedidos», abre tu pedido y toca «Pagar por transferencia». Ahí ves las cuentas de tu vendedor.',
      '2. Haz la transferencia en tu banco.',
      '3. Escribe el monto y la fecha, adjunta el comprobante y toca «Enviar comprobante». Tu vendedor lo confirma cuando ve el dinero en su cuenta.',
      'Si prefieres efectivo, toca «Pagar en efectivo al recibir» y espera a que tu vendedor lo acepte. Si el pedido es para otra persona o va por encomienda, no se puede pagar todo en efectivo.',
      'Para combinar, toca «Una parte por transferencia y otra en efectivo» y escribe cuánto transfieres. Tu vendedor debe aceptar el resto.',
      'Necesitas internet.',
    ],
    acciones: ['PEDIDOS', 'VENDEDOR'],
  },
  {
    forma:
      /\b(hago|hacer|hace|creo|crear|envio|enviar|realizo|realizar|termino|terminar|finalizo|finalizar|completo|completar|mando|mandar) .*\b(pedido|compra|orden)\b|\b(como|ayuda (para|a)) (compro|comprar|se compra|pido|pedir)\b/,
    parrafos: [
      '1. Abre un producto y toca «Agregar al carrito».',
      '2. Entra al «Carrito» y revisa las cantidades y el total.',
      '3. Elige cómo lo recibes (retiro, delivery o encomienda), toca «Crear pedido» y confírmalo.',
      '4. En tu pedido, toca «Enviar mi pedido por WhatsApp» para coordinar la entrega con tu vendedor.',
      'Sin internet, el pedido se guarda en tu celular y se envía solo cuando vuelva la conexión.',
    ],
    acciones: ['CARRITO'],
  },
  {
    forma:
      /\b(domicilio|delivery|envian|envios|retir\w+|recog\w+|recojo)\b|\b(como|donde|cuando) (me |lo |la |los |las )*entreg\w+|\b(demora|tarda|llega|entregan?)\b.*\b(pedido|compra|encargo)\b|\b(pedido|compra|encargo)\b.*\b(demora|tarda|llega|entregan?)\b/,
    parrafos: [
      'Entregamos únicamente en Ecuador. En el carrito, en «¿Cómo recibes tu pedido?», eliges:',
      '• Retiro: no cuesta nada.',
      '• Delivery: solo en la ciudad de tu vendedor. Su costo se suma al total y lo ves en el carrito.',
      '• Encomienda: a otra ciudad. Se paga aparte y tu vendedor te dice cuánto cuesta.',
      'El día y la hora los coordinas con tu vendedor.',
      'Si vives en otro país, puedes pedir para alguien de aquí: en el carrito, en «¿Quién recibe el pedido?», elige «Otra persona».',
      'Abre tu pedido en «Mis pedidos» para ver su estado y toca «Enviar mi pedido por WhatsApp» para preguntarle.',
    ],
    acciones: ['PEDIDOS', 'VENDEDOR'],
  },
  {
    forma: /\bencargos?\b|\b(agreg|us|ped|pid|escrib)\w* .*\bcodigos?\b/,
    parrafos: [
      '«Por encargo» es lo que no está en stock: se pide a la marca y tu vendedor confirma si hay.',
      '1. Busca el producto en la revista de «Catálogos» y mira su código.',
      '2. En el «Carrito», abre «Agregar por código», elige la marca y escribe el código.',
      '3. Revisa que sea el producto y toca «Agregar por encargo».',
    ],
    acciones: ['CATALOGOS', 'CARRITO'],
  },
  {
    forma: /\b(2x1|promocion\w*|descuentos?)\b/,
    parrafos: [
      'En el «Carrito», toca el botón de información junto a «Desct. por promociones»: explica el descuento con un ejemplo.',
      'En los 2x1 del catálogo pagas una sola vez y eliges el código del segundo producto.',
    ],
    acciones: ['CARRITO'],
  },
  {
    forma: /\b(fidelidad|fichas|premios?)\b/,
    parrafos: [
      'Cada pedido entregado suma una ficha y con 5 fichas ganas un premio.',
      'Al crear un pedido, el «Carrito» te deja usarlo o guardarlo para después.',
    ],
    acciones: ['FIDELIDAD'],
  },
  {
    forma: /\bguard\w+ .*\bdespues\b|\b(guardados|favoritos)\b/,
    parrafos: [
      'En el «Carrito» o en la ficha de un producto, toca «Guardar para después».',
      'Lo encuentras en «Guardados» y desde ahí lo devuelves al carrito cuando quieras.',
    ],
    acciones: ['GUARDADOS'],
  },
  {
    forma: /\b(quit|elimin|borr|sac|cambi|vaci)\w* .*\b(carrito|cantidad(es)?|productos?)\b/,
    parrafos: ['En el «Carrito», usa «+» y «−» para cambiar la cantidad, o «Quitar» para sacar un producto.'],
    acciones: ['CARRITO'],
  },
  {
    forma: /\b(veo|ver|abro|abrir|descarg\w+|encuentro|estan?|hojear) .*\b(revistas?|catalogos?)\b/,
    parrafos: [
      'Entra a «Catálogos» y toca «Ver revista» para hojearla.',
      'Si la descargas en la app del celular, también la ves sin internet.',
    ],
    acciones: ['CATALOGOS'],
  },
  {
    forma: /\bsin (internet|conexion|datos|wifi)\b/,
    parrafos: [
      'Sin internet puedes ver los productos guardados, usar el carrito, crear pedidos y preguntarme.',
      'Para pagar, subir el comprobante o cambiar tus datos necesitas conexión.',
    ],
    acciones: [],
  },
  {
    forma:
      /\b(olvide (de )?(comprar|terminar|mi carrito|el carrito)|me olvide|se me olvido|cambie de opinion|no me alcanza|(muy|esta) car[oa]|lo estoy pensando|no estoy segur[oa]|no tengo (dinero|plata))\b/,
    directo: true,
    parrafos: [
      'No pasa nada: tu carrito sigue guardado en este celular.',
      'Puedes cambiar las cantidades, quitar lo que no quieras o tocar «Guardar para después».',
      'Si buscas algo más económico, dime el tipo de producto y hasta cuánto quieres gastar.',
    ],
    acciones: ['CARRITO'],
  },
  {
    forma:
      /\basesor\w*\b|\btengo (un |una |unas )?(problemas?|dudas?|inconvenientes?)\b|\b(uso|usar|funciona) (la |esta )?(app|aplicacion)\b|\bque hago\b|\b(hablar|contactar|contacto|comunic\w+|escribir\w*|llamar) .*\b(vendedor\w*|alguien|persona|ustedes)\b/,
    directo: true,
    parrafos: [
      'Puedo guiarte para hacer un pedido, pagar, pedir por encargo, cancelar o cambiar tu clave: dime cuál.',
      'Si prefieres hablar con una persona, escríbele a tu vendedor.',
    ],
    acciones: ['VENDEDOR'],
  },
];

/** Los pasos de lo que pide; `null` si no pregunta por el uso de la app. */
export function buscarGuia(normal: string): Guia | null {
  if (PIDE_CONFIRMACION.test(normal)) return null;
  const pideAyuda = PIDE_AYUDA.test(normal);
  const tramite = TRAMITES.find((t) => (t.directo === true || pideAyuda) && t.forma.test(normal));
  return tramite === undefined ? null : { parrafos: tramite.parrafos, acciones: tramite.acciones };
}
