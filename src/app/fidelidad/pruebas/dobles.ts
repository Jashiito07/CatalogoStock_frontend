import { Provider } from '@angular/core';

import { GestionFidelidad, ResultadoFidelidad } from '../aplicacion/gestion-fidelidad';
import { Album } from '../dominio/fidelidad';

export function album(parcial: Partial<Album> = {}): Album {
  return { activo: true, fichasPorPremio: 5, fichas: 2, premio: null, ...parcial };
}

/** `GestionFidelidad` falsa: devuelve el álbum indicado (o ninguno). */
export function proveerFidelidadFalsa(resultado: ResultadoFidelidad = { album: null, enLinea: true }): Provider {
  return { provide: GestionFidelidad, useValue: { consultar: async () => resultado } };
}
