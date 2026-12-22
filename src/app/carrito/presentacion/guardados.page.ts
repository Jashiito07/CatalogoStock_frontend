import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';

import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { CarritoEnPantalla } from './carrito-en-pantalla';
import { recargarAlActualizarCatalogo } from './recargar-al-actualizar-catalogo';
import { aVistaLinea, VistaLinea } from './vista-carrito';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';
import { EstadoCatalogoLocal } from '../../productos/presentacion/estado-catalogo-local';

/**
 * Productos guardados para después (F5: RF-CAR-05, RF-CAR-06; CA-15). Siguen ahí tras cerrar
 * la app (RNF-08). «Mover al carrito» solo si el producto está en el catálogo guardado;
 * si no, muestra «No disponible por ahora» y la fecha de reposición si la hay (CA-09, D-88).
 */
@Component({
  selector: 'app-guardados',
  imports: [
    IonContent,
    IonRefresher,
    RecargarDirective,
    SenalRecargarComponent,
    IonFooter,
    RouterLink,
    ButtonDirective,
    Card,
    ConfirmDialog,
    Message,
    Tag,
    BarraPestanasComponent,
  ],
  templateUrl: './guardados.page.html',
  styleUrl: './carrito.page.scss',
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuardadosPage {
  private readonly local = inject(EstadoCatalogoLocal);
  protected readonly carrito = inject(CarritoEnPantalla);

  constructor() {
    recargarAlActualizarCatalogo();
  }
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);

  protected readonly lineas = computed<VistaLinea[]>(() => this.carrito.guardados().map(aVistaLinea));
  protected readonly ocupado = signal<string | null>(null);

  ionViewWillEnter(): void {
    void this.carrito.recargar();
  }

  protected async moverAlCarrito(linea: VistaLinea): Promise<void> {
    if (await this.ejecutar(linea, () => this.carrito.moverAlCarrito(linea.id))) {
      this.mensajes.add({
        severity: 'success',
        summary: 'Movido al carrito',
        detail: `«${linea.nombre}» está ahora en tu carrito.`,
        life: 3000,
      });
    }
  }

  protected confirmarQuitar(linea: VistaLinea): void {
    this.confirmacion.confirm({
      key: 'guardados',
      header: '¿Quitar de guardados?',
      message: `Se quitará «${linea.nombre}» de tus guardados.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitar(linea),
    });
  }

  private async quitar(linea: VistaLinea): Promise<void> {
    if (await this.ejecutar(linea, () => this.carrito.quitarGuardado(linea.id))) {
      this.mensajes.add({
        severity: 'info',
        summary: 'Quitado de guardados',
        detail: `«${linea.nombre}» ya no está en tus guardados.`,
        life: 3000,
      });
    }
  }

  private async ejecutar(linea: VistaLinea, accion: () => Promise<void>): Promise<boolean> {
    if (this.ocupado() !== null) return false;
    this.ocupado.set(linea.id);
    try {
      await accion();
      return true;
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo actualizar tus guardados',
        detail: error instanceof Error && error.name === 'ErrorProductoNoDisponible'
          ? error.message
          : 'Inténtalo de nuevo.',
        life: 5000,
      });
      return false;
    } finally {
      this.ocupado.set(null);
    }
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> =>
    Promise.all([this.local.actualizar(), this.carrito.recargar()]).then(([ok]) => ok);
}
