import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { Dialog } from 'primeng/dialog';

import { Dinero } from '../../compartido/dominio/dinero';
import {
  ejemploPromocion,
  OrigenPromocion,
  PROMOCION_REVISTA,
  PROMOCION_REVISTA_OFERTA,
  PROMOCION_STOCK,
} from '../dominio/promociones';
import { enDolares } from './vista-carrito';

/** Precio de referencia del ejemplo cuando el carrito está vacío. */
const PRECIO_REFERENCIA = Dinero.desdeTexto('10.00');

/**
 * D-137: «Entiende el desct. por promo con un ejemplo real», como en la revista digital de la marca:
 * una tabla con 1 y 2 unidades de un producto del carrito y lo que descuenta la promoción.
 */
@Component({
  selector: 'app-promocion-explicada',
  imports: [Dialog],
  templateUrl: './promocion-explicada.component.html',
  styleUrl: './promocion-explicada.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromocionExplicadaComponent {
  readonly visible = model(false);
  /** El producto del ejemplo; sin productos, uno de referencia de $10.00 en stock. */
  readonly nombre = input<string | null>(null);
  readonly precio = input<Dinero | null>(null);
  readonly origen = input<OrigenPromocion>('STOCK');

  protected readonly porcentajes = { stock: PROMOCION_STOCK, revista: PROMOCION_REVISTA, oferta: PROMOCION_REVISTA_OFERTA };
  protected readonly ejemplo = computed(() => {
    const e = ejemploPromocion(this.precio() ?? PRECIO_REFERENCIA, this.precio() === null ? 'STOCK' : this.origen());
    return {
      porcentaje: e.porcentaje,
      una: enDolares(e.unaUnidad),
      dos: enDolares(e.dosUnidades),
      dosConPromocion: enDolares(e.dosConPromocion),
      descuento: enDolares(e.descuentoDos),
    };
  });
  protected readonly titulo = computed(() => this.nombre() ?? 'Producto de ejemplo');
}
