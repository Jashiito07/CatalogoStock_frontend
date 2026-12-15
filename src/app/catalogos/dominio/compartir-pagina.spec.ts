import { Dinero } from '../../compartido/dominio/dinero';
import { CodigoEncargo } from './codigo-encargo';
import { archivoParaCompartir, MAXIMO_PRODUCTOS_EN_TEXTO, textoParaCompartir } from './compartir-pagina';
import { BotonPedir } from './pedir-revista';

const codigo = (cod: string, precio: string): CodigoEncargo => ({
  catalogoId: 'cat',
  catalogoNombre: 'Campaña 12',
  marcaId: 'm',
  marcaNombre: 'Yanbal',
  codigo: cod,
  nombre: 'Producto',
  precio: Dinero.desdeTexto(precio),
  precioNormal: null,
  pagina: 7,
  dosPorUno: false,
  combinacion: null,
  zona: null,
});

const boton = (nombre: string, ...opciones: CodigoEncargo[]): BotonPedir => ({
  id: `7:${opciones[0]?.codigo}`,
  pagina: 7,
  zona: { x: 0, y: 0, ancho: 10, alto: 10 },
  nombre,
  opciones,
});

describe('Enviar la página por WhatsApp (D-140, RN-05)', () => {
  it('lleva el catálogo, la página y cada producto con sus códigos y su precio', () => {
    const texto = textoParaCompartir('Yanbal · Campaña 12', 7, [
      boton('Cielo EDL', codigo('2042', '32')),
      boton('Labial', codigo('4683', '9.5'), codigo('4684', '9.5')),
    ]);
    expect(texto.split('\n')).toEqual([
      'Yanbal · Campaña 12 · Pág. 7',
      '• Cielo EDL — CÓD. 2042 — $32.00',
      '• Labial — CÓD. 4683, 4684 — $9.50',
      'Pídelo en la app CatálogoStock.',
    ]);
  });

  it('sin productos o sin nombre de catálogo también se puede enviar; con muchos, resume', () => {
    expect(textoParaCompartir(null, 3, [])).toBe('Catálogo · Pág. 3\nPídelo en la app CatálogoStock.');
    const muchos = Array.from({ length: MAXIMO_PRODUCTOS_EN_TEXTO + 2 }, (_, i) => boton(`P${i}`, codigo(String(100 + i), '1')));
    expect(textoParaCompartir('C12', 9, muchos)).toContain('…y 2 productos más en la página.');
    expect(archivoParaCompartir(15)).toBe('catalogo-pagina-15.jpg');
  });
});
