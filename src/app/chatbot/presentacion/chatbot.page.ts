import { Location } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonFooter } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';

import { AccionesProducto } from '../../carrito/presentacion/acciones-producto';
import { RecordatorioCarrito } from '../../carrito/presentacion/recordatorio-carrito';
import { ABRIR_ENLACE, CONECTIVIDAD } from '../../compartido/compartido.providers';
import { EtiquetaEstadoComponent } from '../../compartido/presentacion/etiqueta-estado/etiqueta-estado.component';
import { HojaProductoComponent } from '../../compartido/presentacion/hoja-producto/hoja-producto.component';
import { VistaEstado, VistaProducto } from '../../compartido/presentacion/vistas';
import { enlaceWhatsApp } from '../../pedidos/dominio/mensaje-whatsapp';
import { conFuentesDeFotos } from '../../productos/aplicacion/casos-uso/fuentes-fotos';
import { precioEnTexto } from '../../productos/dominio/producto';
import { EstadoCatalogoLocal } from '../../productos/presentacion/estado-catalogo-local';
import { aVistaProducto } from '../../productos/presentacion/vista-producto';
import { CATALOGO_LOCAL, FOTOS_LOCALES } from '../../productos/productos.providers';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { primerNombre } from '../../usuarios/dominio/sesion';
import { API_TIENDA } from '../../usuarios/usuarios.providers';
import { OrigenFicha } from '../dominio/ficha';
import { esDespedida, LARGO_MAXIMO_PREGUNTA } from '../dominio/pregunta';
import { AccionChat } from '../dominio/respuesta';
import { ConversacionChatbot, Turno } from './conversacion-chatbot';

const ESTADOS: Readonly<Record<OrigenFicha, VistaEstado>> = {
  STOCK: { texto: 'En stock', icono: 'pi pi-check-circle', tipo: 'ok' },
  ENCARGO: { texto: 'Por encargo', icono: 'pi pi-clock', tipo: 'info' },
  NO_DISPONIBLE: { texto: 'No disponible', icono: 'pi pi-ban', tipo: 'warn' },
};

/** D-182: lo que dura «Deshacer» después de limpiar. */
const ESPERA_DESHACER_MS = 8000;

/** Pantallas a las que lleva una respuesta. */
const ENLACES: Readonly<
  Record<Exclude<AccionChat, 'VENDEDOR'>, { readonly ruta: string; readonly icono: string; readonly texto: string }>
> = {
  CATALOGOS: { ruta: '/catalogos', icono: 'pi pi-file-pdf', texto: 'Ver catálogos' },
  PEDIDOS: { ruta: '/pedidos', icono: 'pi pi-receipt', texto: 'Mis pedidos' },
  CARRITO: { ruta: '/carrito', icono: 'pi pi-shopping-cart', texto: 'Mi carrito' },
  GUARDADOS: { ruta: '/guardados', icono: 'pi pi-heart', texto: 'Guardados' },
  CUENTA: { ruta: '/cuenta', icono: 'pi pi-user', texto: 'Mi cuenta' },
  FIDELIDAD: { ruta: '/fidelidad', icono: 'pi pi-gift', texto: 'Mi fidelidad' },
};

/** Mensaje que el Cliente revisa y envía por WhatsApp; no confirma nada (RN-05). */
export function mensajeDeConsulta(pregunta: string, producto: string | null, tienda: string | null): string {
  const sobre = producto === null ? '' : ` sobre «${producto}»`;
  return `Hola${tienda ? ` ${tienda}` : ''} 👋\nTengo una consulta${sobre} en CatálogoStock:\n\n${pregunta}`;
}

/**
 * Chatbot y asistente de productos (F10: RF-BOT-01 a RF-BOT-03, RF-ASI-01; D-179). Responde solo con
 * los datos guardados en el celular, también sin conexión.
 */
@Component({
  selector: 'app-chatbot',
  imports: [
    IonContent,
    IonFooter,
    FormsModule,
    RouterLink,
    ButtonDirective,
    InputText,
    Message,
    EtiquetaEstadoComponent,
    HojaProductoComponent,
  ],
  templateUrl: './chatbot.page.html',
  styleUrl: './chatbot.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatbotPage {
  protected readonly conversacion = inject(ConversacionChatbot);
  protected readonly local = inject(EstadoCatalogoLocal);
  protected readonly acciones = inject(AccionesProducto);
  private readonly recordatorio = inject(RecordatorioCarrito);
  private readonly catalogo = inject(CATALOGO_LOCAL);
  private readonly fotos = inject(FOTOS_LOCALES);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly tienda = inject(API_TIENDA);
  private readonly abrirEnlace = inject(ABRIR_ENLACE);
  private readonly gestor = inject(GestorSesion);
  private readonly mensajes = inject(MessageService);
  private readonly router = inject(Router);
  private readonly ubicacion = inject(Location);
  private readonly inyector = inject(Injector);

  protected readonly estados = ESTADOS;
  protected readonly enlaces = ENLACES;
  protected readonly largoMaximo = LARGO_MAXIMO_PREGUNTA;
  protected readonly precio = precioEnTexto;
  protected readonly texto = signal('');
  protected readonly seleccionado = signal<VistaProducto | null>(null);
  protected readonly hojaAbierta = signal(false);
  /** Lo que se acaba de limpiar, mientras se puede deshacer. */
  protected readonly borrados = signal<readonly Turno[] | null>(null);
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');

  /** Se pide al entrar: así WhatsApp se abre en el mismo toque (Safari bloquea lo que se abre después). */
  private contacto: { readonly numero: string | null; readonly tienda: string | null } | null = null;

  constructor() {
    const alSalir = inject(DestroyRef);
    alSalir.onDestroy(() => clearTimeout(this.reloj));
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(alSalir))
      .subscribe((parametros) => void this.elegir(parametros.get('producto')));
  }

  ionViewWillLeave(): void {
    this.olvidarBorrados();
  }

  protected limpiar(): void {
    this.olvidarBorrados();
    this.borrados.set(this.conversacion.limpiar());
    this.reloj = setTimeout(() => this.borrados.set(null), ESPERA_DESHACER_MS);
  }

  protected deshacer(): void {
    this.conversacion.restaurar(this.borrados() ?? []);
    this.olvidarBorrados();
  }

  private olvidarBorrados(): void {
    clearTimeout(this.reloj);
    this.borrados.set(null);
  }

  ionViewWillEnter(): void {
    void this.recordatorio.revisar();
    void this.conversacion.actualizarDatos();
    void this.cargarContacto();
  }

  private async elegir(id: string | null): Promise<void> {
    if (await this.conversacion.elegirProducto(id)) return;
    this.mensajes.add({
      severity: 'warn',
      summary: 'Ese producto ya no está disponible',
      detail: 'Puedes preguntar por otro.',
      life: 5000,
    });
  }

  private async cargarContacto(): Promise<void> {
    if (this.contacto !== null || !(await this.conectividad.estaConectado())) return;
    try {
      const [numero, tienda] = await Promise.all([this.tienda.whatsapp(), this.tienda.nombreComercial()]);
      this.contacto = { numero, tienda };
    } catch {
      // Sin el número, WhatsApp deja elegir el contacto (D-142).
    }
  }

  protected async enviar(texto = this.texto()): Promise<void> {
    if (texto.trim() === '' || this.conversacion.ocupado()) return;
    this.texto.set('');
    if (esDespedida(texto)) return this.despedirse();
    const respondida = this.conversacion.preguntar(texto);
    this.mostrarUltima();
    await respondida;
    this.mostrarUltima();
  }

  /** D-186: «chao», «adiós» o «salir» cierran el chat y llevan a Inicio; la conversación se conserva. */
  private async despedirse(): Promise<void> {
    const usuario = this.gestor.actual()?.usuario;
    this.mensajes.add({
      severity: 'success',
      summary: usuario ? `¡Hasta pronto, ${primerNombre(usuario)}!` : '¡Hasta pronto!',
      detail: 'Cuando quieras, vuelve a «Pregúntame».',
      life: 4000,
    });
    await this.router.navigateByUrl('/inicio');
  }

  private mostrarUltima(): void {
    afterNextRender(
      () => {
        const ultima = this.lista()?.nativeElement.lastElementChild;
        ultima?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      },
      { injector: this.inyector },
    );
  }

  protected volver(): void {
    const estado = this.ubicacion.getState() as { navigationId?: number } | null;
    if ((estado?.navigationId ?? 1) > 1) this.ubicacion.back();
    else void this.router.navigateByUrl('/inicio');
  }

  protected async verProducto(id: string): Promise<void> {
    const [producto] = await conFuentesDeFotos(
      await this.catalogo.buscarPorIds([id]),
      this.fotos,
      this.local.enLinea(),
    );
    if (producto === undefined) return;
    const vista = aVistaProducto(producto);
    this.seleccionado.set(vista);
    this.hojaAbierta.set(true);
    this.local.guardarFotoGrande(vista.imagenDetalleRemota ?? null);
  }

  /** RF-BOT-03, RN-15: abre WhatsApp con la pregunta; el Cliente la revisa y la envía. */
  protected escribirAlVendedor(pregunta: string, producto: string | null): void {
    if (!this.local.enLinea()) {
      this.mensajes.add({
        severity: 'warn',
        summary: 'Necesitas internet para abrir WhatsApp',
        detail: 'Inténtalo cuando vuelva la conexión.',
        life: 5000,
      });
      return;
    }
    if ((this.contacto?.numero ?? null) === null) {
      this.mensajes.add({
        severity: 'info',
        summary: 'Elige a tu vendedor en WhatsApp',
        detail: 'Su número no está registrado o no se pudo consultar.',
        life: 6000,
      });
    }
    const mensaje = mensajeDeConsulta(pregunta, producto, this.contacto?.tienda ?? null);
    this.abrirEnlace(enlaceWhatsApp(this.contacto?.numero ?? null, mensaje));
  }
}
