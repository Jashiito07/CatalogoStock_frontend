import { Dinero } from '../../compartido/dominio/dinero';
import { PedidoApp } from './pedido';

/**
 * F9 (RF-WAP-01, RF-WAP-02, D-143): el resumen del pedido convertido en el mensaje para la vendedora:
 * productos, cantidades, descuentos y total estimado. El Cliente lo revisa y lo puede cambiar antes de
 * enviarlo; enviarlo no confirma nada ni cambia el estado del pedido (RN-05, CA-29). TypeScript puro.
 */
export function mensajeDelPedido(pedido: PedidoApp, tienda: string | null): string {
  const dolares = (monto: Dinero) => `$${monto.aTexto()}`;
  const referencia = pedido.numero ?? 'nuevo (aún sin número, se está enviando)';
  const lineas = [`Hola${tienda ? ` ${tienda}` : ''} 👋`, `Te escribo por mi pedido ${referencia} de CatálogoStock:`, ''];
  for (const linea of pedido.lineas) {
    const codigos = linea.codigos.length > 0 ? ` (CÓD. ${linea.codigos.join(' + ')})` : '';
    const origen = linea.tipo === 'ENCARGO' ? ' · por encargo' : '';
    const precio = linea.precioUnitario === null ? 'sin precio' : dolares(linea.total);
    lineas.push(`• ${linea.cantidad} × ${linea.nombre}${codigos}${origen} — ${precio}`);
    if (linea.regalo) lineas.push(`   🎁 Incluye gratis: ${linea.cantidad > 1 ? `${linea.cantidad} × ` : ''}${linea.regalo}`);
  }
  lineas.push('');
  if (!pedido.descuentoPromociones.esCero()) lineas.push(`Desct. por promociones: −${dolares(pedido.descuentoPromociones)}`);
  if (pedido.premioFidelidad) {
    lineas.push(
      pedido.descuentoFidelidad.esCero()
        ? 'Premio de fidelidad: lo uso en este pedido'
        : `Premio de fidelidad: −${dolares(pedido.descuentoFidelidad)}`,
    );
  }
  lineas.push(`Total estimado: ${dolares(pedido.total)}`);
  if (pedido.destinatario) {
    const { nombre, telefono, ciudad } = pedido.destinatario;
    lineas.push(`Es para otra persona: ${nombre}, ${telefono}, ${ciudad} (Ecuador)`);
  }
  if (pedido.nota) lineas.push(`Nota: ${pedido.nota}`);
  lineas.push('', '¿Me confirmas disponibilidad y la entrega? Gracias.');
  return lineas.join('\n');
}

/** Formato E.164 de Ecuador que guarda el servidor (D-14). */
const TELEFONO_E164 = /^\+593\d{9}$/;

/**
 * F9 (RF-WAP-03, D-142): el enlace que abre WhatsApp con el mensaje. Con el número de la vendedora
 * abre su chat; sin número (o con uno inválido), WhatsApp deja elegir el contacto.
 */
export function enlaceWhatsApp(telefono: string | null, mensaje: string): string {
  const numero = telefono !== null && TELEFONO_E164.test(telefono) ? telefono.slice(1) : '';
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
