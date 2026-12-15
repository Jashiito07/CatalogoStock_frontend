import { BotonPedir } from './pedir-revista';

/** Productos que se nombran en el texto al compartir una página (el resto se ve en la imagen). */
export const MAXIMO_PRODUCTOS_EN_TEXTO = 6;

/**
 * D-140: el texto que acompaña a la imagen de la página al enviarla por WhatsApp: catálogo, página y
 * los productos con su código y precio, como se ven en la revista. Compartir no crea pedidos ni
 * cambia estados (RN-05). TypeScript puro (RNF-14).
 */
export function textoParaCompartir(catalogo: string | null, pagina: number, botones: readonly BotonPedir[]): string {
  const lineas = [`${catalogo ?? 'Catálogo'} · Pág. ${pagina}`];
  for (const boton of botones.slice(0, MAXIMO_PRODUCTOS_EN_TEXTO)) {
    const primero = boton.opciones[0];
    if (!primero) continue;
    const codigos = boton.opciones.map((c) => c.codigo).join(', ');
    lineas.push(`• ${boton.nombre} — CÓD. ${codigos} — $${primero.precio.aTexto()}`);
  }
  if (botones.length > MAXIMO_PRODUCTOS_EN_TEXTO) {
    lineas.push(`…y ${botones.length - MAXIMO_PRODUCTOS_EN_TEXTO} productos más en la página.`);
  }
  lineas.push('Pídelo en la app CatálogoStock.');
  return lineas.join('\n');
}

/** Nombre del archivo de la imagen que se comparte. */
export function archivoParaCompartir(pagina: number): string {
  return `catalogo-pagina-${pagina}.jpg`;
}
