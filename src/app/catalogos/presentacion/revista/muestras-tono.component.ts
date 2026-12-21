import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import { ZonaCodigo } from '../../dominio/codigo-encargo';
import { FotoRecorteComponent } from './foto-recorte.component';

/** Una opción de la ficha: su nombre y, si se conocen, la foto del tono en la página y su color. */
export interface MuestraTono {
  readonly codigo: string;
  readonly etiqueta: string;
  readonly color: string | null;
  readonly foto: ZonaCodigo | null;
}

/**
 * D-172: las opciones de un producto para tocar una. Si son tonos, un círculo con la foto real de la
 * uña o el labio (recortada de la página) y su nombre debajo; sin foto, el círculo con su color. Si no
 * son tonos (tallas, letras, versiones), píldoras con el nombre.
 */
@Component({
  selector: 'app-muestras-tono',
  imports: [FotoRecorteComponent],
  templateUrl: './muestras-tono.component.html',
  styleUrl: './muestras-tono.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MuestrasTonoComponent {
  readonly muestras = input.required<readonly MuestraTono[]>();
  /** La página de donde salen las fotos; `null` si aún no se descarga (se ve el color). */
  readonly imagen = input<string | null>(null);
  /** Id del texto que nombra al grupo (accesibilidad). */
  readonly etiquetadoPor = input.required<string>();
  /** Código de la opción elegida. */
  readonly elegido = model<string | null>(null);

  /** Van círculos si al menos la mitad tiene foto o color; la que no, con sus iniciales. */
  protected readonly conCirculos = computed(() => {
    const muestras = this.muestras();
    return muestras.filter((m) => m.color !== null || m.foto !== null).length * 2 >= muestras.length;
  });

  protected iniciales(etiqueta: string): string {
    return etiqueta
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .split(/\s+/)
      .filter((p) => p.length > 0)
      .slice(0, 2)
      .map((p) => p[0].toLocaleUpperCase('es'))
      .join('');
  }
}
