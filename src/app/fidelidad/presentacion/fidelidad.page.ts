import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';

import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { PORCENTAJE_UNA_UNIDAD, PORCENTAJE_VARIAS_UNIDADES } from '../dominio/fidelidad';
import { AlbumFidelidadComponent } from './album-fidelidad.component';
import { EstadoFidelidad } from './estado-fidelidad';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';

/**
 * «Mi fidelidad» (D-97, D-101): el álbum de 5 fichas, el premio y cómo funciona. Sin conexión
 * muestra la última copia guardada.
 */
@Component({
  selector: 'app-fidelidad',
  imports: [IonContent, IonRefresher, RecargarDirective, SenalRecargarComponent, IonFooter, RouterLink, ButtonDirective, Message, Skeleton, AlbumFidelidadComponent, BarraPestanasComponent],
  templateUrl: './fidelidad.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FidelidadPage implements OnInit {
  protected readonly estado = inject(EstadoFidelidad);
  protected readonly unaUnidad = PORCENTAJE_UNA_UNIDAD;
  protected readonly variasUnidades = PORCENTAJE_VARIAS_UNIDADES;

  ngOnInit(): void {
    void this.estado.cargar();
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.estado.cargar().then(() => this.estado.enLinea());
}
