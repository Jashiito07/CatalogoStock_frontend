import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { VERSION_DE_PRUEBA } from './version-de-prueba';

/** D-208: franja fija sobre todas las pantallas mientras la app web es una demostración. */
@Component({
  selector: 'app-franja-prueba',
  template: `
    @if (visible) {
      <p class="franja" role="note" data-prueba="franja-prueba">
        <i class="pi pi-info-circle" aria-hidden="true"></i>
        <span><strong>Versión de prueba:</strong> no hagas pagos reales</span>
      </p>
    }
  `,
  styles: `
    .franja {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--cs-espacio-2);
      margin: 0;
      padding: calc(0.375rem + env(safe-area-inset-top)) var(--cs-espacio-3) 0.375rem;
      background: var(--cs-acento);
      color: var(--cs-sobre-acento);
      font-size: var(--cs-texto-sm);
      line-height: 1.3;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FranjaPruebaComponent {
  protected readonly visible = inject(VERSION_DE_PRUEBA);
}
