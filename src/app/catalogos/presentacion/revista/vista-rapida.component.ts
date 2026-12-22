import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { enDolares, textoDescuento } from '../../../carrito/presentacion/vista-carrito';
import { BotonPedir, fotoPropiaDe, recorteDe } from '../../dominio/pedir-revista';
import { FotoRecorteComponent } from './foto-recorte.component';

/**
 * REV2: tarjeta flotante al tocar «Pedir» o un producto, como en la revista digital de la marca:
 * foto, nombre, precio normal tachado, precio de oferta, «Lo quiero en mi pedido» y «Ver detalle».
 * Si el producto tiene varios tonos o tallas, o es un SET, «Lo quiero» lleva a la ficha para elegir.
 */
@Component({
  selector: 'app-vista-rapida',
  imports: [ButtonDirective, FotoRecorteComponent],
  templateUrl: './vista-rapida.component.html',
  styleUrl: './vista-rapida.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VistaRapidaComponent {
  readonly boton = input.required<BotonPedir>();
  /** La página donde está el producto (para su foto); `null` si no está descargada. */
  readonly imagenPagina = input<string | null>(null);
  readonly ocupado = input(false);
  readonly loQuiero = output<void>();
  readonly verDetalle = output<void>();
  readonly cerrar = output<void>();

  protected readonly primero = computed(() => this.boton().opciones[0]);
  protected readonly recorte = computed(() => recorteDe(this.boton()));
  protected readonly propia = computed(() => fotoPropiaDe(this.boton()));
  protected readonly precio = computed(() => enDolares(this.primero().precio));
  protected readonly precioNormal = computed(() => {
    const normal = this.primero().precioNormal;
    return normal === null ? null : enDolares(normal);
  });
  protected readonly descuento = computed(() => textoDescuento(this.primero().precioNormal, this.primero().precio));
  /** «Precio oferta» solo si hay un precio normal más alto; si no, es el precio a secas. */
  protected readonly etiquetaPrecio = computed(() => (this.precioNormal() === null ? 'Precio' : 'Precio oferta'));
  /** Cuántas opciones hay para elegir (tonos, tallas, versiones). */
  protected readonly opciones = computed(() => this.boton().opciones.length);
  protected readonly esSet = computed(() => this.boton().opciones.some((c) => c.combinacion !== null));
}
