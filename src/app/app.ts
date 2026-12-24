import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { Toast } from 'primeng/toast';

import { FranjaPruebaComponent } from './compartido/presentacion/version-de-prueba/franja-prueba.component';

/** Estructura de la app: Ionic aporta el contenedor y la navegación; PrimeNG, los avisos. */
@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet, Toast, FranjaPruebaComponent],
  template: `
    <ion-app>
      <p-toast position="top-center" />
      <app-franja-prueba />
      <div class="pantallas">
        <ion-router-outlet />
      </div>
    </ion-app>
  `,
  styles: `
    ion-app {
      display: flex;
      flex-direction: column;
    }

    /* Las pantallas de Ionic ocupan todo su contenedor: el que queda debajo de la franja. */
    .pantallas {
      position: relative;
      flex: 1;
      min-height: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
