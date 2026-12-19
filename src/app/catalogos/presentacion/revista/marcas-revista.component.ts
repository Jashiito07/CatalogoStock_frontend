import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PestanaMarca } from './estado-revista';

/** REV2: pestañas para pasar a la revista de otra marca (Yanbal, Leonisa…). */
@Component({
  selector: 'app-marcas-revista',
  imports: [RouterLink],
  template: `
    <nav class="marcas" aria-label="Revistas por marca">
      @for (p of pestanas(); track p.id) {
        <a
          class="marca"
          [class.marca--actual]="p.id === actual()"
          [attr.aria-current]="p.id === actual() ? 'page' : null"
          [routerLink]="['/catalogos', p.id, 'revista']"
          replaceUrl
          >{{ p.marca }}</a
        >
      }
    </nav>
  `,
  styleUrl: './marcas-revista.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarcasRevistaComponent {
  readonly pestanas = input<readonly PestanaMarca[]>([]);
  readonly actual = input('');
}
