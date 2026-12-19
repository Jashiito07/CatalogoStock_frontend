import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { BotonColocado, BotonPedir } from '../../dominio/pedir-revista';

/**
 * Una página de la revista con sus botones «Pedir» encima (D-119, parte D; REV2). Mientras la imagen
 * no llega se ve un espacio del mismo tamaño, para que la lista vertical no salte. Cada botón va en
 * % de la página, sobre la foto del producto y sin chocar con otro (`colocarBotones`). Empieza como
 * un círculo con la manito y se despliega solo en «Pedir» cuando la página aparece en pantalla.
 */
@Component({
  selector: 'app-lamina-revista',
  templateUrl: './lamina-revista.component.html',
  styleUrl: './lamina-revista.component.scss',
  imports: [ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaminaRevistaComponent {
  readonly numero = input.required<number>();
  /** URL de la imagen grande; `null` mientras se descarga. */
  readonly imagen = input<string | null>(null);
  readonly fallo = input(false);
  readonly botones = input<readonly BotonColocado[]>([]);
  /** REV2: la página ya se vio; los botones pasan de la manito sola a «Pedir» y se quedan así. */
  readonly desplegar = input(false);
  readonly pedir = output<BotonPedir>();
  readonly reintentar = output<void>();
  /** D-140: enviar esta página por WhatsApp (imagen y texto). */
  readonly compartir = output<void>();
}
