import { ChangeDetectionStrategy, Component, computed, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';

import { ABRIR_ENLACE } from '../../compartido/compartido.providers';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { PagoPedidoComponent } from '../../pagos/presentacion/pago-pedido/pago-pedido.component';
import { API_TIENDA } from '../../usuarios/usuarios.providers';
import { ErrorCancelacion, ErrorDevolucionAlCarrito, ErrorModificacion } from '../aplicacion/gestion-pedidos';
import { lineasPorDecidir, PedidoApp } from '../dominio/pedido';
import { enlaceWhatsApp, mensajeDelPedido, mensajeDeUbicacion } from '../dominio/mensaje-whatsapp';
import { PedidosEnPantalla } from './pedidos-en-pantalla';
import { aVistaPedido } from './vista-pedido';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';

/**
 * Detalle de un pedido (RF-PED-02, RF-PED-05): líneas por sección (D-95), avisos de revisión y
 * cancelar (RF-PED-07, D-115) con confirmación (RNF-12).
 */
@Component({
  selector: 'app-detalle-pedido',
  imports: [
    IonContent,
    IonRefresher,
    RecargarDirective, SenalRecargarComponent,
    IonFooter,
    RouterLink,
    ButtonDirective,
    Card,
    ConfirmDialog,
    Message,
    Tag,
    BarraPestanasComponent,
    PagoPedidoComponent,
  ],
  templateUrl: './detalle-pedido.page.html',
  styleUrl: './pedidos.page.scss',
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetallePedidoPage {
  /** Parámetro de la ruta `/pedidos/:clave`. */
  protected readonly clave = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((parametros) => parametros.get('clave') ?? '')),
    { initialValue: '' },
  );

  protected readonly pedidos = inject(PedidosEnPantalla);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);
  private readonly router = inject(Router);
  private readonly tienda = inject(API_TIENDA);
  private readonly abrirEnlace = inject(ABRIR_ENLACE);
  /** D-143: recién creado (viene del carrito con `?nuevo=1`): se invita a enviarlo por WhatsApp. */
  protected readonly recienCreado = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('nuevo') === '1')),
    { initialValue: false },
  );
  protected readonly abriendoWhatsapp = signal(false);

  protected readonly cancelando = signal(false);
  protected readonly devolviendo = signal(false);
  protected readonly quitando = signal<string | null>(null);
  /** D-147: líneas sin stock en las que el Cliente aún no eligió esperar ni quitar. */
  protected readonly porDecidir = computed(() => {
    const pedido = this.pedidoOficial();
    const esperando = this.pedidos.esperando();
    return pedido === null ? [] : lineasPorDecidir(pedido).filter((l) => l.id !== null && !esperando.has(l.id));
  });
  protected readonly esperando = this.pedidos.esperando;

  constructor() {
    // D-147: al volver a la app se trae el estado oficial sin recargar la página (no se pierde lo
    // escrito en el formulario de pago); así el aviso de stock se quita cuando el Vendedor repone.
    const documento = inject(DOCUMENT);
    const alVolver = () => {
      if (documento.visibilityState === 'visible') void this.pedidos.sincronizar();
    };
    documento.addEventListener('visibilitychange', alVolver);
    inject(DestroyRef).onDestroy(() => documento.removeEventListener('visibilitychange', alVolver));
  }
  /** El pedido oficial guardado en el celular (CA-18). */
  protected readonly pedidoOficial = computed(() => {
    const clave = this.clave();
    return this.pedidos.pedidos().find((p) => p.clave === clave || p.idServidor === clave) ?? null;
  });
  protected readonly vista = computed(() => {
    const pedido = this.pedidoOficial();
    return pedido === null ? null : aVistaPedido(pedido);
  });

  /**
   * F9 (RF-WAP-01 a RF-WAP-03, CA-29): abre WhatsApp con el resumen del pedido para la vendedora; el
   * Cliente lo revisa y lo envía. No cambia el estado (RN-05). Sin número de la vendedora, WhatsApp
   * deja elegir el contacto (D-142).
   */
  protected enviarPorWhatsapp(): Promise<void> {
    return this.abrirWhatsapp(mensajeDelPedido);
  }

  /** D-195: abre el chat del Vendedor; el Cliente adjunta allí su ubicación. */
  protected enviarUbicacion(): Promise<void> {
    return this.abrirWhatsapp(mensajeDeUbicacion);
  }

  private async abrirWhatsapp(mensaje: (pedido: PedidoApp, tienda: string | null) => string): Promise<void> {
    const pedido = this.pedidoOficial();
    if (pedido === null || this.abriendoWhatsapp()) return;
    this.abriendoWhatsapp.set(true);
    try {
      const [numero, nombre] = await Promise.all([
        this.tienda.whatsapp().catch(() => null),
        this.tienda.nombreComercial().catch(() => null),
      ]);
      if (numero === null) {
        this.mensajes.add({
          severity: 'info',
          summary: 'Tu vendedora aún no registró su WhatsApp',
          detail: 'Elige su contacto en WhatsApp para enviarle el pedido.',
          life: 6000,
        });
      }
      this.abrirEnlace(enlaceWhatsApp(numero, mensaje(pedido, nombre)));
    } finally {
      this.abriendoWhatsapp.set(false);
    }
  }

  /** F7: tras elegir transferencia o enviar el comprobante se trae el estado oficial. */
  protected alCambiarPago(): void {
    void this.pedidos.sincronizar();
  }

  ionViewWillEnter(): void {
    void this.pedidos.recargar();
    // D-147: también trae el estado oficial (por ejemplo, si el Vendedor ya repuso el stock).
    void this.pedidos.sincronizar();
  }

  /** D-147: el Cliente espera a que llegue el producto; ya puede pagar. */
  protected esperar(idLinea: string | null): void {
    if (idLinea === null) return;
    this.pedidos.esperar(idLinea);
    this.mensajes.add({
      severity: 'info',
      summary: 'Esperarás el producto',
      detail: 'Tu vendedor lo apartará cuando llegue y luego confirmará el pedido.',
      life: 4000,
    });
  }

  /** D-147: quitar la línea sin stock baja el total; se confirma antes (RNF-12). */
  protected confirmarQuitar(idLinea: string | null, nombre: string): void {
    if (idLinea === null) return;
    this.confirmacion.confirm({
      key: 'pedido',
      header: '¿Quitar del pedido?',
      message: `Se quitará «${nombre}» y el total bajará. Esto no se puede deshacer.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Volver',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitar(idLinea, nombre),
    });
  }

  private async quitar(idLinea: string, nombre: string): Promise<void> {
    if (this.quitando() !== null) return;
    this.quitando.set(idLinea);
    try {
      await this.pedidos.quitarLinea(this.clave(), idLinea);
      this.mensajes.add({ severity: 'success', summary: 'Producto quitado', detail: `${nombre}: el total ya se actualizó.`, life: 4000 });
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo quitar',
        detail: error instanceof ErrorModificacion ? error.message : 'Revisa tu conexión e inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.quitando.set(null);
    }
  }

  /** APP-02: lo rechazado vuelve al carrito para corregirlo y pedir de nuevo. */
  protected async devolverAlCarrito(): Promise<void> {
    if (this.devolviendo()) return;
    this.devolviendo.set(true);
    try {
      const noDisponibles = await this.pedidos.devolverAlCarrito(this.clave());
      this.mensajes.add(
        noDisponibles.length === 0
          ? { severity: 'success', summary: 'Tus productos volvieron al carrito', life: 4000 }
          : {
              severity: 'warn',
              summary: 'Tus productos volvieron al carrito',
              detail: `Ya no están disponibles: ${noDisponibles.join(', ')}.`,
              life: 8000,
            },
      );
      await this.router.navigate(['/carrito']);
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo devolver al carrito',
        detail: error instanceof ErrorDevolucionAlCarrito ? error.message : 'Inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.devolviendo.set(false);
    }
  }

  protected confirmarCancelar(): void {
    const vista = this.vista();
    if (vista === null) return;
    this.confirmacion.confirm({
      key: 'pedido',
      header: '¿Cancelar el pedido?',
      message: vista.quizasRecibido
        ? 'Tu vendedor pudo haber recibido este pedido. También lo cancelaremos con él; si no hay internet, se hará solo cuando vuelva.'
        : vista.pendienteEnvio
          ? 'Este pedido aún no se envía: se borrará de tu celular y no llegará a tu vendedor.'
          : 'Tu vendedor verá el pedido como cancelado. Esto no se puede deshacer.',
      icon: 'pi pi-times-circle',
      acceptLabel: 'Cancelar pedido',
      rejectLabel: 'Volver',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.cancelar(),
    });
  }

  private async cancelar(): Promise<void> {
    if (this.cancelando()) return;
    this.cancelando.set(true);
    try {
      const resultado = await this.pedidos.cancelar(this.clave(), '');
      this.mensajes.add(
        resultado?.cancelacionPendiente === true
          ? {
              severity: 'info',
              summary: 'Cancelación guardada',
              detail: 'Se enviará a tu vendedor cuando vuelva el internet.',
              life: 5000,
            }
          : { severity: 'info', summary: 'Pedido cancelado', life: 3000 },
      );
      if (resultado === null) await this.router.navigate(['/pedidos']);
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo cancelar',
        detail: error instanceof ErrorCancelacion ? error.message : 'Revisa tu conexión e inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.cancelando.set(false);
    }
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.pedidos.sincronizar().then((r) => r !== null);
}
