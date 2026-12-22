import { FICHAS, MARCAS_CHATBOT, stock } from '../pruebas/datos-de-prueba';
import { buscarFichas, indexar } from './busqueda';
import { interpretarPregunta } from './pregunta';

const indice = indexar(FICHAS);
const buscar = (texto: string) => {
  const { fichas, exacta } = buscarFichas(indice, interpretarPregunta(texto, MARCAS_CHATBOT));
  return { nombres: fichas.map((f) => f.nombre), exacta };
};

describe('buscarFichas (F10, D-179)', () => {
  it('exige todas las palabras, en el nombre o en la descripción', () => {
    expect(buscar('labial mate').nombres).toEqual(['Labial Mate Rojo', 'Ya! Labial Líquido Mate']);
    expect(buscar('labial wine red').nombres).toEqual(['Ya! Labial Líquido Mate']);
  });

  it('acepta plurales y el género de los colores', () => {
    expect(buscar('labiales rojos').nombres).toEqual(['Labial Mate Rojo']);
    expect(buscar('camisetas negras').nombres).toHaveLength(2);
  });

  it('«perfumes» no es «perfumado», y la talla cuenta', () => {
    const otros = indexar([stock('Jabón Perfumado', '3.00'), ...FICHAS]);
    const nombres = (texto: string) =>
      buscarFichas(otros, interpretarPregunta(texto, MARCAS_CHATBOT)).fichas.map((f) => f.nombre);
    expect(nombres('perfumes')).not.toContain('Jabón Perfumado');
    expect(nombres('camiseta negra talla L')).toEqual(['Camiseta manga corta · Negro · Talla L']);
  });

  it('pone primero los que llevan la palabra en el nombre', () => {
    expect(buscar('perfumes').nombres).toEqual(['Perfume Dendur', 'Ccori Rubí']);
  });

  it('una palabra corta no coincide con el comienzo de otra', () => {
    expect(buscar('gel').nombres).toEqual(['Delineador en Gel']);
    expect(buscar('man').nombres).toEqual([]);
  });

  it('el código se busca exacto; si se dijo «código» y no existe, no propone nada', () => {
    expect(buscar('5489').nombres).toEqual(['Delineador en Gel']);
    expect(buscar('código 548')).toEqual({ nombres: [], exacta: true });
  });

  it('filtra por marca y por precio', () => {
    expect(buscar('labial de Yanbal').nombres).toEqual(['Ya! Labial Líquido Mate']);
    expect(buscar('perfumes hasta $32').nombres).toEqual(['Perfume Dendur']);
    expect(buscar('perfumes de menos de $32').nombres).toEqual([]);
  });

  it('propone parecidos y lo dice: una letra mal escrita o la primera palabra', () => {
    expect(buscar('lavial mate')).toEqual({ nombres: ['Labial Mate Rojo', 'Ya! Labial Líquido Mate'], exacta: false });
    expect(buscar('labial fucsia')).toEqual({ nombres: ['Labial Mate Rojo', 'Ya! Labial Líquido Mate'], exacta: false });
  });

  it('CA-33: lo que no existe no trae otra cosa del mismo color', () => {
    expect(buscar('iPhone rojo').nombres).toEqual([]);
  });
});
