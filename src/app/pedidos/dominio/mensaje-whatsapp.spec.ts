import { Dinero } from '../../compartido/dominio/dinero';
import { enlaceWhatsApp, mensajeDelPedido, mensajeDeUbicacion } from './mensaje-whatsapp';
import { nuevoPedido } from './pedido';

const { pedido } = nuevoPedido(
  '6f1c8e2a-1b2c-4d3e-8f90-000000000009',
  [
    { tipo: 'INMEDIATA', productoId: 'p1', nombre: 'Crema', cantidad: 2, precio: Dinero.desdeTexto('12.50') },
    { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['4683', '5104'], nombre: 'Set Rímel + Delineador', cantidad: 1, precio: Dinero.desdeTexto('19.50') },
  ],
  'Lo recojo el viernes',
  new Date('2026-12-14T15:00:00.000Z'),
);

describe('Mensaje del pedido por WhatsApp (F9: RF-WAP-01 a RF-WAP-03, CA-29, RN-05)', () => {
  it('lleva productos, cantidades, códigos, descuentos, total estimado y la nota', () => {
    const texto = mensajeDelPedido(pedido, 'Carina Quintero');
    expect(texto).toContain('Hola Carina Quintero');
    expect(texto).toContain('aún sin número');
    expect(texto).toContain('• 2 × Crema — $25.00');
    expect(texto).toContain('• 1 × Set Rímel + Delineador (CÓD. 4683 + 5104) · por encargo — $19.50');
    expect(texto).toContain('Desct. por promociones: −$1.25');
    expect(texto).toContain('Total estimado: $43.25');
    expect(texto).toContain('Nota: Lo recojo el viernes');
  });

  it('D-182 / D-184: dice lo que va gratis y quién recibe', () => {
    const texto = mensajeDelPedido(
      {
        ...pedido,
        destinatario: { nombre: 'María López', telefono: '+593991234567', ciudad: 'Manta' },
        lineas: pedido.lineas.map((l) => ({ ...l, regalo: 'Jabón en Barra, 90 g' })),
      },
      null,
    );
    expect(texto).toContain('🎁 Incluye gratis: 2 × Jabón en Barra, 90 g');
    expect(texto).toContain('Es para otra persona: María López, +593991234567, Manta (Ecuador)');
  });

  it('D-195: dice cómo lo recibe, el delivery y que la encomienda va aparte', () => {
    const entrega = { tipo: 'DELIVERY', direccion: 'Calle 1', ubicacionPorWhatsapp: false, destino: null, transporte: null } as const;
    const delivery = mensajeDelPedido({ ...pedido, entrega: { ...entrega, costo: '1.50', costoEncomienda: null } }, null);
    expect(delivery).toContain('Delivery: $1.50');
    expect(delivery).toContain('Entrega: Delivery a Calle 1');
    const encomienda = { ...entrega, tipo: 'ENCOMIENDA', destino: 'Loja', costo: '0.00', costoEncomienda: null } as const;
    const texto = mensajeDelPedido({ ...pedido, entrega: encomienda }, null);
    expect(texto).toContain('Encomienda a Loja, por cualquier transporte que llegue');
    expect(texto).toContain('se paga aparte');
    expect(mensajeDeUbicacion({ ...pedido, numero: 'P-000123' })).toContain('mi ubicación para el delivery de mi pedido P-000123');
  });

  it('con número del servidor y sin tienda configurada también se arma', () => {
    const texto = mensajeDelPedido({ ...pedido, numero: 'P-000123', premioFidelidad: true }, null);
    expect(texto.startsWith('Hola 👋')).toBe(true);
    expect(texto).toContain('pedido P-000123');
    expect(texto).toContain('Premio de fidelidad: lo uso en este pedido');
  });

  it('D-142: abre el chat de la vendedora si hay número válido; si no, WhatsApp deja elegir el contacto', () => {
    expect(enlaceWhatsApp('+593987654321', 'Hola')).toBe('https://wa.me/593987654321?text=Hola');
    expect(enlaceWhatsApp(null, 'Hola y adiós')).toBe('https://wa.me/?text=Hola%20y%20adi%C3%B3s');
    expect(enlaceWhatsApp('0987654321', 'x')).toBe('https://wa.me/?text=x');
  });
});
