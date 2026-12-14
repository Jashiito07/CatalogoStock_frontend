import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ZonaCodigo } from '../../dominio/codigo-encargo';
import { fondoDeRecorte } from '../../dominio/pedir-revista';

/**
 * REV2 (D-130): la foto de un producto, recortada de la página de la revista. No se guarda otra
 * imagen: es la misma página, ampliada y movida para que solo se vea el producto.
 */
@Component({
  selector: 'app-foto-recorte',
  template: '',
  styleUrl: './foto-recorte.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.aria-label]': 'descripcion()',
    '[style.background-image]': 'fondo()',
    '[style.background-size]': 'estilo().tamanio',
    '[style.background-position]': 'estilo().posicion',
    '[style.aspect-ratio]': 'estilo().proporcion',
    '[class.foto--vacia]': 'imagen() === null',
  },
})
export class FotoRecorteComponent {
  /** URL de la página entera; `null` mientras se descarga. */
  readonly imagen = input<string | null>(null);
  readonly recorte = input.required<ZonaCodigo>();
  readonly descripcion = input('Foto del producto');

  protected readonly estilo = computed(() => fondoDeRecorte(this.recorte()));
  protected readonly fondo = computed(() => {
    const url = this.imagen();
    return url === null ? 'none' : `url("${url}")`;
  });
}
