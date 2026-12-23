import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter } from '@ionic/angular';
import { ButtonDirective } from 'primeng/button';

import { EstadoDelivery } from '../../carrito/presentacion/estado-delivery';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';

/**
 * «Cómo comprar» (RF-CAT-06, D-206): los pasos, las formas de entrega y las de pago que la app
 * tiene hoy. El separado con abono (RN-19 a RN-22) no se menciona mientras no exista (DEC-03).
 * Funciona sin conexión: el costo del delivery es el último conocido.
 */
@Component({
  selector: 'app-como-comprar',
  imports: [IonContent, IonFooter, RouterLink, ButtonDirective, BarraPestanasComponent],
  templateUrl: './como-comprar.page.html',
  styleUrl: './como-comprar.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComoComprarPage implements OnInit {
  private readonly estadoDelivery = inject(EstadoDelivery);

  protected readonly costoDelivery = computed(() => `$${this.estadoDelivery.delivery().costo}`);
  protected readonly dondeDelivery = computed(() => {
    const { ciudad } = this.estadoDelivery.delivery();
    return ciudad === null ? 'en la ciudad de tu vendedor' : `en ${ciudad}`;
  });

  ngOnInit(): void {
    void this.estadoDelivery.cargar();
  }
}
