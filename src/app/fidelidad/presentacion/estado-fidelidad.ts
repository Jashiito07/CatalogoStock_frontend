import { computed, inject, Injectable, signal } from '@angular/core';

import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { GestionFidelidad } from '../aplicacion/gestion-fidelidad';
import { Album, puedeUsarPremio } from '../dominio/fidelidad';

/**
 * Álbum de fidelidad en pantalla (D-101): lo comparten «Mi fidelidad», Inicio y el Carrito. Se
 * vuelve a consultar al abrir cada una (y al crear un pedido, porque puede reservar el premio).
 */
@Injectable({ providedIn: 'root' })
export class EstadoFidelidad {
  private readonly gestion = inject(GestionFidelidad);
  private readonly gestor = inject(GestorSesion);

  readonly album = signal<Album | null>(null);
  readonly enLinea = signal(true);
  readonly cargando = signal(false);
  /** D-99: hay un premio para usar en el próximo pedido. */
  readonly premioDisponible = computed(() => puedeUsarPremio(this.album()));

  async cargar(): Promise<void> {
    const usuarioId = this.gestor.actual()?.usuario.id ?? null;
    if (usuarioId === null) {
      this.album.set(null);
      return;
    }
    this.cargando.set(true);
    try {
      const { album, enLinea } = await this.gestion.consultar(usuarioId);
      this.album.set(album);
      this.enLinea.set(enLinea);
    } finally {
      this.cargando.set(false);
    }
  }
}
