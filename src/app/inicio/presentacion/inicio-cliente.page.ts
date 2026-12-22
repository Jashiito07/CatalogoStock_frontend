import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';

import { RecordatorioCarrito } from '../../carrito/presentacion/recordatorio-carrito';
import { RecordatorioCarritoComponent } from '../../carrito/presentacion/recordatorio-carrito.component';
import { EstadoPortada } from '../../catalogos/presentacion/portada/estado-portada';
import { OfertasPortadaComponent } from '../../catalogos/presentacion/portada/ofertas-portada.component';
import { PortadaVivaComponent } from '../../catalogos/presentacion/portada/portada-viva.component';
import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';
import { AlbumFidelidadComponent } from '../../fidelidad/presentacion/album-fidelidad.component';
import { EstadoFidelidad } from '../../fidelidad/presentacion/estado-fidelidad';
import { ConsultarProductos } from '../../productos/aplicacion/casos-uso/consultar-productos.caso-uso';
import { SIN_FILTROS } from '../../productos/dominio/consulta';
import { EstadoCatalogoLocal } from '../../productos/presentacion/estado-catalogo-local';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { primerNombre, Usuario } from '../../usuarios/dominio/sesion';

/**
 * Inicio del Cliente, «Portada viva» (D-188, DEC-138): la revista de la campaña llena la parte
 * alta y cambia sola; debajo, las ofertas del día, la fidelidad y los accesos. Los productos en
 * stock viven en Explorar; aquí queda un acceso con cuántos hay. Solo muestra datos reales de las
 * revistas y del catálogo; sin conexión avisa que no son definitivos (RN-07).
 */
@Component({
  selector: 'app-inicio-cliente',
  imports: [
    IonContent,
    IonRefresher,
    IonFooter,
    RecargarDirective,
    SenalRecargarComponent,
    RouterLink,
    ButtonDirective,
    Message,
    Skeleton,
    BarraPestanasComponent,
    PortadaVivaComponent,
    OfertasPortadaComponent,
    AlbumFidelidadComponent,
    RecordatorioCarritoComponent,
  ],
  templateUrl: './inicio-cliente.page.html',
  styleUrl: './inicio-cliente.page.scss',
  providers: [EstadoPortada],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InicioClientePage implements OnInit {
  private readonly gestor = inject(GestorSesion);
  private readonly consultarProductos = inject(ConsultarProductos);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly destroyRef = inject(DestroyRef);
  private readonly local = inject(EstadoCatalogoLocal);
  private readonly recordatorio = inject(RecordatorioCarrito);
  protected readonly portada = inject(EstadoPortada);
  /** FID (D-101): el álbum de fidelidad, con el aviso del premio. */
  protected readonly fidelidad = inject(EstadoFidelidad);

  private readonly usuario = signal<Usuario | null>(this.gestor.actual()?.usuario ?? null);
  protected readonly enLinea = signal(true);
  /** `false` cuando otra pantalla tapa Inicio: la portada deja de moverse. */
  protected readonly aLaVista = signal(true);
  /** Cuántos productos en stock hay en Explorar; 0 = no se muestra el acceso. */
  protected readonly enStock = signal(0);

  protected readonly saludo = computed(() => {
    const usuario = this.usuario();
    return usuario ? `Hola, ${primerNombre(usuario)}` : 'Hola';
  });
  protected readonly textoStock = computed(
    () => `${this.enStock()} ${this.enStock() === 1 ? 'producto' : 'productos'} en stock`,
  );

  constructor() {
    // F4: tras cada descarga del catálogo se vuelve a contar desde SQLite (D-81).
    effect(() => {
      this.local.version();
      void this.contarStock();
    });
  }

  ionViewWillEnter(): void {
    this.aLaVista.set(true);
    // D-180: Ionic conserva la pantalla; al volver se revisa cuánto lleva el carrito.
    void this.recordatorio.revisar();
    void this.portada.revisar();
  }

  ionViewWillLeave(): void {
    this.aLaVista.set(false);
  }

  ngOnInit(): void {
    void this.fidelidad.cargar();
    void this.portada.cargar();
    this.destroyRef.onDestroy(this.gestor.suscribir((sesion) => this.usuario.set(sesion?.usuario ?? null)));
    void this.conectividad.estaConectado().then((conectado) => this.enLinea.set(conectado));
    void this.conectividad
      .alCambiar((conectado) => {
        const volvio = conectado && !this.enLinea();
        this.enLinea.set(conectado);
        if (volvio) void this.portada.cargar();
      })
      .then((dejarDeOir) => this.destroyRef.onDestroy(dejarDeOir));
  }

  protected reintentar(): void {
    this.portada.carga.set('cargando');
    void this.portada.cargar();
  }

  private async contarStock(): Promise<void> {
    try {
      this.enStock.set((await this.consultarProductos.ejecutar(SIN_FILTROS, 1)).total);
    } catch {
      // Sin datos guardados no se anuncia el stock; Explorar explica qué falta.
    }
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> =>
    Promise.all([this.portada.cargar(true), this.local.actualizar(), this.fidelidad.cargar()]).then(
      ([portada, productos]) => portada && productos,
    );
}
