import { codigoRemoto, ID_LEONISA, ID_YANBAL } from '../pruebas/datos-de-prueba';
import { aCodigoEncargo, CodigoEncargo, CodigoRemoto } from './codigo-encargo';
import { ofertasDelDia } from './portada';

const ZONA = { x: 10, y: 80, ancho: 20, alto: 4 };
const RECORTE = { x: 10, y: 20, ancho: 40, alto: 40 };

function oferta(codigo: string, pagina: number, precio: string, extra: Partial<CodigoRemoto> = {}, id = ID_YANBAL): CodigoEncargo {
  return aCodigoEncargo(
    codigoRemoto(codigo, `Producto ${codigo}`, precio, { precioNormal: '40.00', pagina, zona: ZONA, recorte: RECORTE, ...extra }),
    { id, nombre: 'C13', marcaId: `m-${id}`, marcaNombre: id === ID_YANBAL ? 'Yanbal' : 'Leonisa' },
  );
}

describe('Ofertas de la Portada viva (D-188)', () => {
  const numeros = (lista: ReturnType<typeof ofertasDelDia>) => lista.map((o) => o.codigo.codigo);

  it('ordena por descuento, con una oferta por página', () => {
    const otraZona = { ...ZONA, x: 60 };
    const codigos = [oferta('1', 3, '30.00'), oferta('2', 4, '20.00'), oferta('3', 4, '32.00', { zona: otraZona })];
    const lista = ofertasDelDia(codigos, [ID_YANBAL], 0, 6);
    expect(numeros(lista)).toEqual(['2', '1']);
    expect(lista[0]).toMatchObject({ porcentaje: 50, pagina: 4, marca: 'Yanbal', nombre: 'Producto 2' });
  });

  it('no anuncia productos sin oferta, 2x1, SET ni sin foto', () => {
    const codigos = [
      oferta('1', 1, '20.00', { precioNormal: null }),
      oferta('2', 2, '20.00', { dosPorUno: true }),
      oferta('3', 3, '20.00', { combinacion: { grupo: 'g', parte: 1 } }),
      oferta('4', 4, '20.00', { recorte: null }),
    ];
    expect(ofertasDelDia(codigos, [ID_YANBAL], 0, 6)).toEqual([]);
  });

  it('alterna las revistas, respeta el máximo y deja fuera las que ya no están publicadas', () => {
    const codigos = [1, 2, 3].flatMap((n) => [oferta(`${n}`, n, '20.00'), oferta(`9${n}`, n, '20.00', {}, ID_LEONISA)]);
    expect(numeros(ofertasDelDia(codigos, [ID_YANBAL, ID_LEONISA], 0, 3))).toEqual(['1', '91', '2']);
    expect(numeros(ofertasDelDia(codigos, [ID_YANBAL], 0, 6))).toEqual(['1', '2', '3']);
  });

  it('cambia cada día y vuelve a empezar al terminar la lista', () => {
    const codigos = [1, 2, 3].map((n) => oferta(`${n}`, n, '20.00'));
    expect(numeros(ofertasDelDia(codigos, [ID_YANBAL], 1, 3))).toEqual(['3', '1', '2']);
  });
});
