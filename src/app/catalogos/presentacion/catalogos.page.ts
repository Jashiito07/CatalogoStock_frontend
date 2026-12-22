import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { ErrorSinConexion } from '../../compartido/dominio/error-api';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { textoLegibleSobre } from '../../productos/dominio/marca';
import { ElementoCatalogo, tamanioEnMb, tamanioRevistaBytes } from '../dominio/catalogo';
import { EstadoCatalogos } from './estado-catalogos';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';

export const MENSAJE_VACIO = 'Tu vendedor todavía no ha publicado catálogos';

/**
 * «Catálogos» del Cliente (P-033, D-65): una tarjeta por catálogo vigente con su marca y
 * tamaño. En el teléfono se descarga una vez y se abre con el visor de PDF, también sin
 * conexión; en el navegador se abre en una pestaña nueva. Pide confirmación antes de
 * quitar un PDF y avisa el tamaño antes de descargar con datos móviles (RNF-12).
 *
 * D-119, parte E: en el teléfono, si la revista está lista, «Descargar revista» guarda sus
 * páginas en lugar del PDF y «Ver revista» funciona sin conexión.
 */
@Component({
  selector: 'app-catalogos',
  imports: [
    IonContent,
    IonRefresher,
    RecargarDirective,
    SenalRecargarComponent,
    IonFooter,
    ButtonDirective,
    Card,
    ConfirmDialog,
    Message,
    ProgressBar,
    Skeleton,
    Tag,
    BarraPestanasComponent,
    RouterLink,
  ],
  templateUrl: './catalogos.page.html',
  styleUrl: './catalogos.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EstadoCatalogos, ConfirmationService],
})
export class CatalogosPage implements OnInit {
  protected readonly estado = inject(EstadoCatalogos);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly mensajeVacio = MENSAJE_VACIO;
  protected readonly esqueletos = [1, 2];
  protected readonly enTelefono = this.estado.guardaEnDispositivo;

  ngOnInit(): void {
    // Al volver la conexión llega la lista oficial; al perderla, solo los descargados.
    void this.conectividad
      .alCambiar(() => void this.estado.cargar())
      .then((dejarDeOir) => this.destroyRef.onDestroy(dejarDeOir));
    void this.estado.cargar();
  }

  protected recargar(): void {
    void this.estado.cargar();
  }

  /**
   * Peso de lo que se guarda en el celular: la revista (aproximado, el servidor no informa el
   * peso de las imágenes) o el PDF.
   */
  protected tamanio(elemento: ElementoCatalogo): string {
    return this.guardaRevista(elemento) && elemento.totalPaginas !== null
      ? `≈ ${tamanioEnMb(tamanioRevistaBytes(elemento.totalPaginas))}`
      : tamanioEnMb(elemento.tamanioBytes);
  }

  /** En el teléfono, la revista lista se guarda en lugar del PDF (salvo un PDF ya guardado). */
  protected guardaRevista(elemento: ElementoCatalogo): boolean {
    if (elemento.revistaGuardada) return true;
    return this.enTelefono && elemento.rutaLocal === null && elemento.totalPaginas !== null;
  }

  /** Texto de la etiqueta de marca: el del servidor si cumple 4.5:1 (RNF-11). */
  protected textoMarca(elemento: ElementoCatalogo): string {
    return textoLegibleSobre(elemento.marca.color, elemento.marca.textoSobreColor);
  }

  /** Con datos móviles (o sin saber la red) se avisa el tamaño antes de descargar. */
  protected async pedirDescarga(elemento: ElementoCatalogo): Promise<void> {
    if (!this.enTelefono || (await this.estado.tipoConexion()) === 'wifi') {
      await this.descargar(elemento);
      return;
    }
    this.confirmacion.confirm({
      key: 'catalogos',
      header: '¿Descargar sin Wi-Fi?',
      message: `${this.guardaRevista(elemento) ? 'La revista' : 'El PDF'} de «${elemento.nombre}» pesa ${this.tamanio(elemento)}. Si usas datos móviles, se descontarán de tu plan.`,
      icon: 'pi pi-wifi',
      acceptLabel: 'Descargar',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.descargar(elemento),
    });
  }

  protected async abrir(elemento: ElementoCatalogo): Promise<void> {
    try {
      await this.estado.abrir(elemento);
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No pudimos abrir el catálogo',
        detail: 'Quítalo del celular y vuelve a descargarlo.',
        life: 5000,
      });
    }
  }

  protected confirmarQuitar(elemento: ElementoCatalogo): void {
    this.confirmacion.confirm({
      key: 'catalogos',
      header: '¿Quitar del celular?',
      message: this.estado.soloDescargados()
        ? `Se borrará «${elemento.nombre}» de este celular. Sin conexión no podrás volver a descargarlo.`
        : `Se borrará «${elemento.nombre}» de este celular. Podrás descargarlo de nuevo cuando quieras.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitar(elemento),
    });
  }

  private async descargar(elemento: ElementoCatalogo): Promise<void> {
    try {
      const actualizado = await this.estado.descargar(elemento);
      if (this.enTelefono) {
        this.mensajes.add({
          severity: 'success',
          ...(actualizado.revistaGuardada
            ? { summary: 'Revista descargada', detail: 'Ya puedes verla, también sin conexión.' }
            : { summary: 'Catálogo descargado', detail: 'Ya puedes abrirlo, también sin conexión.' }),
          life: 3000,
        });
      }
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No pudimos descargar el catálogo',
        detail:
          error instanceof ErrorSinConexion
            ? 'Necesitas conexión a internet para descargarlo.'
            : 'Revisa tu conexión e inténtalo de nuevo.',
        life: 5000,
      });
    }
  }

  private async quitar(elemento: ElementoCatalogo): Promise<void> {
    try {
      await this.estado.quitar(elemento);
      this.mensajes.add({
        severity: 'info',
        summary: 'Catálogo quitado',
        detail: 'Se liberó espacio en tu celular.',
        life: 3000,
      });
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No pudimos quitar el catálogo',
        detail: 'Inténtalo de nuevo.',
        life: 5000,
      });
    }
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.estado.cargar().then(() => this.estado.fallo() === null);
}
