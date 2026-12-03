import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { URLS_POLITICAS } from '../../compartido.providers';

/**
 * Enlaces a la política de privacidad y los términos de uso (RF-USU-07, requisito de Google
 * Play). Abren la página pública en el navegador del teléfono. `eliminar` agrega el enlace a
 * las instrucciones web para eliminar la cuenta.
 */
@Component({
  selector: 'app-enlaces-politicas',
  imports: [ButtonDirective],
  template: `
    <nav class="enlaces-politicas" aria-label="Políticas">
      <a pButton [link]="true" size="small" [href]="urls.privacidad" target="_blank" rel="noopener" data-prueba="enlace-privacidad">
        Política de privacidad
      </a>
      <span aria-hidden="true">·</span>
      <a pButton [link]="true" size="small" [href]="urls.terminos" target="_blank" rel="noopener" data-prueba="enlace-terminos">
        Términos de uso
      </a>
      @if (eliminar()) {
        <span aria-hidden="true">·</span>
        <a pButton [link]="true" size="small" [href]="urls.eliminarCuenta" target="_blank" rel="noopener" data-prueba="enlace-eliminar-web">
          Eliminar cuenta desde la web
        </a>
      }
    </nav>
  `,
  styles: `
    .enlaces-politicas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnlacesPoliticasComponent {
  protected readonly urls = inject(URLS_POLITICAS);
  /** Muestra también el enlace a «Eliminar cuenta desde la web». */
  readonly eliminar = input(false);
}
