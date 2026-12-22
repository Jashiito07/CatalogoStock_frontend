import { RESPUESTA_CON_ERROR, RESPUESTA_PAGO_O_PEDIDO, RESPUESTA_SIN_CATALOGO } from '../dominio/respuesta';
import { agotado, DatosChatbotEnMemoria, FICHAS, stock } from '../pruebas/datos-de-prueba';
import { ResponderPregunta } from './responder-pregunta.caso-uso';

const SIN_CONTEXTO = { producto: null, anterior: null };

describe('ResponderPregunta (F10: CA-30 a CA-33)', () => {
  let datos: DatosChatbotEnMemoria;
  let chatbot: ResponderPregunta;
  const preguntar = async (texto: string, contexto: Parameters<ResponderPregunta['ejecutar']>[1] = SIN_CONTEXTO) => {
    const r = await chatbot.ejecutar(texto, contexto);
    return { ...r, texto: r.parrafos.join('\n'), titulos: r.tarjetas.map((t) => t.titulo) };
  };

  beforeEach(() => {
    datos = new DatosChatbotEnMemoria();
    chatbot = new ResponderPregunta(datos);
  });

  it('CA-30: características y precio coinciden con el catálogo', async () => {
    const r = await preguntar('precio y características del delineador en gel');
    expect(r.texto).toContain('«Delineador en Gel» cuesta $8.00, según el catálogo Campaña 13.');
    expect(r.texto).toContain('Esto dice el catálogo: Color: Negro Mate. Cont. 0.35 g.');
    expect(r.titulos).toEqual(['Delineador en Gel']);
  });

  it('CA-31: «¿qué productos Avon hay en stock?» lista solo los que tienen stock', async () => {
    const r = await preguntar('¿Qué productos Avon hay en stock?');
    expect(r.titulos).toEqual(['Labial Mate Rojo', 'Crema de Manos']);
    expect(r.tarjetas.every((t) => t.ficha.origen === 'STOCK')).toBe(true);
  });

  it('sin stock de la marca lo dice y recuerda que hay por encargo', async () => {
    const r = await preguntar('¿qué hay de Leonisa?');
    expect(r.texto).toContain('Ahora no tengo productos de Leonisa en stock.');
    expect(r.texto).toContain('por encargo');
    expect(r.acciones).toEqual(['VENDEDOR', 'CATALOGOS']);
  });

  it('CA-33 / RN-15: lo que no está en el catálogo se dice y recomienda al vendedor', async () => {
    const r = await preguntar('¿Tienes iPhone 17?');
    expect(r.texto).toContain('No encontré «iphone 17»');
    expect(r.texto).toContain('consúltalo con tu vendedor');
    expect(r.tarjetas).toEqual([]);
    expect(r.acciones).toContain('VENDEDOR');
  });

  it('CA-33 / RN-14: no confirma pagos ni pedidos', async () => {
    expect(await chatbot.ejecutar('confirma mi pago del labial', SIN_CONTEXTO)).toBe(RESPUESTA_PAGO_O_PEDIDO);
  });

  it('RN-14: responde el dato, pero no asegura existencias futuras', async () => {
    const r = await preguntar('¿me aseguras que mañana habrá crema de manos?');
    expect(r.texto).toContain('está en stock');
    expect(r.texto).toContain('No puedo reservar productos ni asegurar');
    expect(r.acciones).toContain('VENDEDOR');
  });

  it('si pide stock y solo hay por encargo, lo aclara', async () => {
    const r = await preguntar('¿hay delineador en stock?');
    expect(r.texto).toContain('no lo tengo en stock: se pide por encargo');
    expect(r.texto).toContain('Tu vendedor confirma la disponibilidad con la marca');
  });

  it('junta colores y tallas del mismo producto y precio', async () => {
    const r = await preguntar('camiseta manga corta');
    expect(r.tarjetas.map((t) => [t.titulo, t.opciones])).toEqual([
      ['Camiseta manga corta', 2],
      ['Camiseta manga corta · Vino · Talla XL', 1],
    ]);
    expect(r.texto).toContain('Encontré 2 productos: 2 por encargo.');
  });

  it('CA-09: dice la fecha de reposición de un agotado del carrito o de Guardados', async () => {
    datos.agotadas = [agotado('Rímel Volumen', 'No disponible por ahora. Vuelve aprox. el 05/01/2027.')];
    const r = await preguntar('¿cuándo llega el rímel?');
    expect(r.texto).toBe('«Rímel Volumen»: No disponible por ahora. Vuelve aprox. el 05/01/2027.');
    expect(r.acciones).toEqual(['VENDEDOR']);
  });

  it('de un agotado no da el precio viejo', async () => {
    datos.agotadas = [agotado('Rímel Volumen', 'No disponible por ahora.')];
    expect((await preguntar('¿cuánto cuesta el rímel?')).texto).toContain('No tengo un precio vigente');
  });

  it('no consulta los agotados cuando el producto está en stock (CA-32)', async () => {
    await preguntar('¿cuánto cuesta la crema de manos?');
    expect(datos.consultasDeAgotados).toBe(0);
  });

  it('«¿y cuánto cuesta?» se entiende sobre el producto anterior', async () => {
    const primera = await preguntar('delineador en gel');
    const segunda = await preguntar('¿y cuánto cuesta?', { producto: null, anterior: primera.sobre });
    expect(segunda.texto).toContain('«Delineador en Gel» cuesta $8.00');
    expect((await preguntar('¿y cuánto cuesta?')).texto).toContain('¿De qué producto?');
  });

  it('RF-ASI-01: con un producto elegido responde solo sobre él', async () => {
    const producto = FICHAS[0]!;
    expect((await preguntar('¿cuánto cuesta?', { producto, anterior: null })).texto).toContain('$6.50');
    const r = await preguntar('¿sirve para piel sensible?', { producto, anterior: null });
    expect(r.texto).toContain('No tengo ese dato de «Labial Mate Rojo».');
    expect(r.texto).toContain('Labial de larga duración');
    expect(r.acciones).toEqual(['VENDEDOR']);
  });

  it('no afirma que un producto es lo buscado cuando solo lo menciona su descripción', async () => {
    datos.fichas = [stock('Sérum Primer', '20.40', 'm-yanbal', 'Úsalo luego de tu protector solar.')];
    const r = await preguntar('protector solar');
    expect(r.texto).toBe('Estos lo mencionan en su descripción: 1 en stock.');
    expect(r.titulos).toEqual(['Sérum Primer']);
  });

  it('no recomienda ni opina, pero busca si se nombra un producto', async () => {
    expect((await preguntar('¿qué me recomiendas?')).texto).toContain('No doy opiniones');
    expect((await preguntar('recomiéndame una crema')).titulos).toEqual(['Crema de Manos']);
  });

  it('si nada en stock cumple el precio, lo dice y muestra primero lo que sí hay en stock', async () => {
    const r = await preguntar('perfumes hasta $30');
    expect(r.texto).toBe(
      'En stock no tengo «perfumes» hasta $30.00.\nLo más cercano en stock es «Perfume Dendur», a $32.00.',
    );
    expect(r.titulos).toEqual(['Perfume Dendur']);
  });

  it('con lo que sí cumple el precio, el stock va primero y desde el más barato', async () => {
    datos.fichas = [...FICHAS, stock('Perfume Musk', '20.00', 'm-yanbal')];
    const r = await preguntar('perfumes de 50 dólares');
    expect(r.titulos).toEqual(['Perfume Musk', 'Perfume Dendur', 'Ccori Rubí']);
  });

  it('si no hay nada a ese precio, dice cuál es el más cercano', async () => {
    const r = await preguntar('delineador hasta $5');
    expect(r.texto).toBe(
      'No encontré «delineador» hasta $5.00.\nLo más cercano por encargo es «Delineador en Gel», a $8.00.',
    );
    expect(r.titulos).toEqual(['Delineador en Gel']);
  });

  it('«baratos» ordena por precio', async () => {
    expect((await preguntar('labiales baratos')).titulos).toEqual(['Labial Mate Rojo', 'Ya! Labial Líquido Mate']);
  });

  it('muestra como máximo 5 productos y dice cuántos hay', async () => {
    datos.fichas = Array.from({ length: 8 }, (_, i) => stock(`Labial ${i + 1}`, '5.00'));
    const r = await preguntar('labial');
    expect(r.tarjetas).toHaveLength(5);
    expect(r.texto).toContain('Encontré 8 productos: 8 en stock.');
  });

  it('sin datos guardados lo dice, y un fallo de lectura no rompe la conversación', async () => {
    datos.versionActual = null;
    expect(await chatbot.ejecutar('labial', SIN_CONTEXTO)).toBe(RESPUESTA_SIN_CATALOGO);
    datos.version = async () => Promise.reject(new Error('sqlite'));
    expect(await chatbot.ejecutar('labial', SIN_CONTEXTO)).toBe(RESPUESTA_CON_ERROR);
  });

  it('lee todo una sola vez por descarga', async () => {
    await preguntar('labial');
    await preguntar('crema');
    expect(datos.lecturas).toBe(1);
    datos.versionActual = 'v2';
    await preguntar('crema');
    expect(datos.lecturas).toBe(2);
  });
});
