import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Message } from 'primeng/message';

import { VERSION_DE_PRUEBA } from './version-de-prueba';

/** D-208: justo antes de pedir o pagar, recuerda que el pedido no es real. */
@Component({
  selector: 'app-aviso-sin-pagos',
  imports: [Message],
  template: `
    @if (visible) {
      <p-message severity="warn" icon="pi pi-exclamation-triangle" data-prueba="aviso-sin-pagos">
        <strong>No transfieras dinero.</strong> Esta es una versión de prueba: los pedidos no son reales ni se entregan.
      </p-message>
    }
  `,
  styles: `
    :host:not(:empty) {
      display: block;
      margin-bottom: var(--cs-espacio-3);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvisoSinPagosComponent {
  protected readonly visible = inject(VERSION_DE_PRUEBA);
}
