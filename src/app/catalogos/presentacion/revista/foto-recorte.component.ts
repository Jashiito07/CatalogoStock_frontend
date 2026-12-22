import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';

import { URL_API } from '../../../compartido/compartido.providers';
import { resolverUrlImagen } from '../../../productos/infraestructura/api-productos.http';
import { ZonaCodigo } from '../../dominio/codigo-encargo';
import { fondoDeRecorte } from '../../dominio/pedir-revista';

/**
 * REV2 (D-130): la foto de un producto, recortada de la página de la revista. No se guarda otra
 * imagen: es la misma página, ampliada y movida para que solo se vea el producto. D-187: si el
 * Vendedor subió una foto, se muestra esa; si no se puede cargar (sin conexión), queda el recorte.
 */
@Component({
  selector: 'app-foto-recorte',
  template: `
    @if (urlPropia(); as url) {
      <img class="foto__propia" [src]="url" alt="" draggable="false" (error)="fallo.set(true)" />
    }
  `,
  styleUrl: './foto-recorte.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.aria-label]': 'descripcion()',
    '[style.background-image]': 'fondo()',
    '[style.background-size]': 'estilo().tamanio',
    '[style.background-position]': 'estilo().posicion',
    '[style.aspect-ratio]': 'urlPropia() ? 1 : estilo().proporcion',
    '[class.foto--vacia]': 'imagen() === null',
  },
})
export class FotoRecorteComponent {
  private readonly urlApi = inject(URL_API);

  /** URL de la página entera; `null` mientras se descarga. */
  readonly imagen = input<string | null>(null);
  readonly recorte = input.required<ZonaCodigo>();
  /** D-187: ruta de la foto que subió el Vendedor (`/api/v1/imagenes/<uuid>.webp`). */
  readonly propia = input<string | null>(null);
  readonly descripcion = input('Foto del producto');

  /** La foto propia no cargó; con otra foto se vuelve a intentar. */
  protected readonly fallo = linkedSignal({ source: this.propia, computation: () => false });
  protected readonly urlPropia = computed(() => {
    const ruta = this.propia();
    return ruta === null || this.fallo() ? null : resolverUrlImagen(this.urlApi, ruta);
  });

  protected readonly estilo = computed(() => fondoDeRecorte(this.recorte()));
  protected readonly fondo = computed(() => {
    const url = this.imagen();
    return url === null || this.urlPropia() !== null ? 'none' : `url("${url}")`;
  });
}
