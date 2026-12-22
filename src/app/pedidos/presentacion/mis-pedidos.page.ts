import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';

import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { PedidosEnPantalla } from './pedidos-en-pantalla';
import { aVistaPedido } from './vista-pedido';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';

/**
 * Mis pedidos (RF-PED-04, RF-PED-05, CA-18, CA-19): los de la cuenta, del más nuevo al más viejo,
 * con su estado oficial. Funciona sin conexión con lo guardado en el celular.
 */
@Component({
  selector: 'app-mis-pedidos',
  imports: [IonContent, IonRefresher, RecargarDirective, SenalRecargarComponent, IonFooter, RouterLink, ButtonDirective, Card, Message, Tag, BarraPestanasComponent],
  templateUrl: './mis-pedidos.page.html',
  styleUrl: './pedidos.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MisPedidosPage {
  protected readonly pedidos = inject(PedidosEnPantalla);
  protected readonly vistas = computed(() => this.pedidos.pedidos().map(aVistaPedido));
  protected readonly enCola = computed(() => this.vistas().filter((p) => p.pendienteEnvio).length);

  ionViewWillEnter(): void {
    void this.pedidos.sincronizar();
  }

  protected actualizar(): void {
    void this.pedidos.sincronizar();
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.pedidos.sincronizar().then((r) => r !== null);
}
