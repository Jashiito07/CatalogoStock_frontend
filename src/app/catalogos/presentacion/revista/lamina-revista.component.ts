import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { BotonPedir, centroDelBoton } from '../../dominio/pedir-revista';

/**
 * Una página de la revista con sus botones «Pedir» encima (D-119, parte D). La lámina mide lo
 * mismo que su imagen, así que cada botón se coloca en % de la página donde está impreso el
 * producto y sigue en su sitio al ampliar.
 */
@Component({
  selector: 'app-lamina-revista',
  templateUrl: './lamina-revista.component.html',
  styleUrl: './lamina-revista.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.lamina--doble]': 'doble()',
    '[class.lamina--ampliada]': 'ampliada()',
  },
})
export class LaminaRevistaComponent {
  readonly numero = input.required<number>();
  /** URL `blob:` de la imagen grande. */
  readonly imagen = input.required<string>();
  readonly botones = input<readonly BotonPedir[]>([]);
  readonly doble = input(false);
  readonly ampliada = input(false);
  readonly pedir = output<BotonPedir>();

  protected centroDe(boton: BotonPedir): { readonly x: number; readonly y: number } {
    return centroDelBoton(boton.zona);
  }
}
