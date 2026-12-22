import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';

import { RecordatorioCarrito } from './recordatorio-carrito';

/** Tarjeta de Inicio con el carrito olvidado (D-180). */
@Component({
  selector: 'app-recordatorio-carrito',
  imports: [RouterLink, ButtonDirective, Card],
  template: `
    @if (recordatorio.textoEnInicio(); as texto) {
      <p-card role="status" data-prueba="recordatorio-carrito">
        <div class="recordatorio">
          <h2><i class="pi pi-shopping-cart" aria-hidden="true"></i> ¿Todo bien con tu compra?</h2>
          <p>{{ texto }} Si algo te detuvo, te ayudo paso a paso.</p>
          <div class="recordatorio__acciones">
            <a pButton routerLink="/carrito" id="recordatorio-ver" size="small" [rounded]="true">Ver mi carrito</a>
            <a
              pButton
              routerLink="/preguntar"
              id="recordatorio-ayuda"
              severity="secondary"
              size="small"
              [outlined]="true"
              [rounded]="true"
            >
              <i class="pi pi-comments" aria-hidden="true"></i>
              Necesito ayuda
            </a>
            <button
              pButton
              type="button"
              id="recordatorio-ahora-no"
              severity="secondary"
              size="small"
              [text]="true"
              [rounded]="true"
              (click)="recordatorio.silenciar()"
            >
              Ahora no
            </button>
          </div>
        </div>
      </p-card>
    }
  `,
  styles: `
    .recordatorio {
      display: flex;
      flex-direction: column;
      gap: var(--cs-espacio-2);
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: 1.0625rem;
    }

    .recordatorio__acciones {
      display: flex;
      flex-wrap: wrap;
      gap: var(--cs-espacio-2);
    }
  `,
  host: { '[hidden]': 'recordatorio.textoEnInicio() === null' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordatorioCarritoComponent {
  protected readonly recordatorio = inject(RecordatorioCarrito);
}
