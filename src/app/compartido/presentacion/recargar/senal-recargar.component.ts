import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * D-176: la señal que aparece arriba al deslizar para recargar: ola azul con el logo dentro de un aro
 * y productos que caen en la bolsa, que se pinta al deslizar y se mece al cargar (diseño 7). Va dentro de `ion-refresher`, que pone las clases del estado
 * (`refresher-pulling`, `refresher-ready`, `refresher-refreshing`); `RecargarDirective` da `--recarga` (0 a 1).
 */
@Component({
  selector: 'app-senal-recargar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './senal-recargar.component.html',
  styleUrl: './senal-recargar.component.scss',
  host: { 'aria-hidden': 'true' },
})
export class SenalRecargarComponent {
  /** Lo que dice mientras llegan los datos. */
  readonly texto = input('Actualizando…');
}
