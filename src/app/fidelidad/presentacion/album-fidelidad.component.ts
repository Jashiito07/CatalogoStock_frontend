import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Tag } from 'primeng/tag';

import { Album } from '../dominio/fidelidad';

/**
 * Álbum de fichas (D-101): una ficha por pedido entregado, premio al completar 5. `compacto` es la
 * tarjeta de Inicio (con enlace a «Mi fidelidad»); sin él, el álbum grande de la pantalla.
 */
@Component({
  selector: 'app-album-fidelidad',
  imports: [RouterLink, Tag],
  templateUrl: './album-fidelidad.component.html',
  styleUrl: './album-fidelidad.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.album--compacto]': 'compacto()' },
})
export class AlbumFidelidadComponent {
  readonly album = input.required<Album>();
  readonly compacto = input(false);

  protected readonly casillas = computed(() =>
    Array.from({ length: this.album().fichasPorPremio }, (_, i) => i < this.album().fichas),
  );
  protected readonly faltan = computed(() => Math.max(0, this.album().fichasPorPremio - this.album().fichas));
  protected readonly etiqueta = computed(
    () => `${this.album().fichas} de ${this.album().fichasPorPremio} fichas`,
  );
}
