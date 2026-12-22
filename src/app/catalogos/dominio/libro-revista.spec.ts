import { describe, expect, it } from 'vitest';

import { hojasCercanas, paginasDelPliego, pliegoDe, textoPliego, ultimoPliego } from './libro-revista';

describe('Revista abierta a dos páginas (D-177)', () => {
  it('la portada va sola y después van de dos en dos', () => {
    expect([1, 2, 3, 4, 5].map(pliegoDe)).toEqual([0, 1, 1, 2, 2]);
    expect(paginasDelPliego(0, 5)).toEqual([1]);
    expect(paginasDelPliego(1, 5)).toEqual([2, 3]);
  });

  it('con total par la contraportada va sola; con impar, acompañada', () => {
    expect(paginasDelPliego(ultimoPliego(148), 148)).toEqual([148]);
    expect(paginasDelPliego(ultimoPliego(147), 147)).toEqual([146, 147]);
  });

  it('solo prepara las hojas de al lado y no se sale de la revista', () => {
    expect(hojasCercanas(0, 148)).toEqual([0, 1]);
    expect(hojasCercanas(10, 148)).toEqual([8, 9, 10, 11]);
    expect(hojasCercanas(74, 148)).toEqual([72, 73]);
  });

  it('el contador dice las dos páginas', () => {
    expect(textoPliego(1, 148)).toBe('1');
    expect(textoPliego(3, 148)).toBe('2 – 3');
  });
});
