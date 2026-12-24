import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';

import { AvisoSinPagosComponent } from '../../compartido/presentacion/version-de-prueba/aviso-sin-pagos.component';
import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { Destinatario, erroresDestinatario, limpiarDestinatario, LINEAS_MAXIMAS } from '../../pedidos/dominio/pedido';
import {
  costoDeEntrega,
  ENTREGA_VACIA,
  erroresEntrega,
  FormularioEntrega,
  limpiarEntrega,
  TipoEntrega,
} from '../../pedidos/dominio/entrega';
import { PedidosEnPantalla } from '../../pedidos/presentacion/pedidos-en-pantalla';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { descuentoEstimado, textoPremio, UnidadesConPrecio } from '../../fidelidad/dominio/fidelidad';
import { EstadoFidelidad } from '../../fidelidad/presentacion/estado-fidelidad';
import { CANTIDAD_MAXIMA, CANTIDAD_MINIMA } from '../dominio/carrito';
import { descuentoPromociones, LineaParaPromocion, origenDeEncargo } from '../dominio/promociones';
import { PromocionExplicadaComponent } from './promocion-explicada.component';
import { AgregarPorCodigoComponent } from './agregar-por-codigo.component';
import { CarritoEnPantalla } from './carrito-en-pantalla';
import { EstadoDelivery } from './estado-delivery';
import { recargarAlActualizarCatalogo } from './recargar-al-actualizar-catalogo';
import { AVISO_POR_ENCARGO, NOTA_DOS_POR_UNO } from '../../catalogos/dominio/codigo-encargo';
import { aVistaEncargo, aVistaLinea, enDolares, VistaEncargo, VistaLinea } from './vista-carrito';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';
import { EstadoCatalogoLocal } from '../../productos/presentacion/estado-catalogo-local';

/**
 * Carrito (F5: RF-CAR-01 a RF-CAR-05; CA-13, CA-14; D-86 a D-88). Funciona sin conexión: lee
 * y escribe en SQLite. El subtotal es exacto y se recalcula al momento; eliminar pide
 * confirmación (RNF-12). El precio y la disponibilidad finales los decide el servidor (F6).
 * D-95: dos secciones, «Entrega inmediata» (stock) y «Por encargo» (código del PDF, F5b).
 */
@Component({
  selector: 'app-carrito',
  imports: [
    IonContent,
    AvisoSinPagosComponent,
    IonRefresher,
    RecargarDirective,
    SenalRecargarComponent,
    IonFooter,
    FormsModule,
    RouterLink,
    ButtonDirective,
    Card,
    ConfirmDialog,
    InputNumber,
    InputText,
    Message,
    SelectButton,
    Tag,
    Textarea,
    BarraPestanasComponent,
    AgregarPorCodigoComponent,
    PromocionExplicadaComponent,
  ],
  templateUrl: './carrito.page.html',
  styleUrl: './carrito.page.scss',
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarritoPage {
  private readonly local = inject(EstadoCatalogoLocal);
  protected readonly carrito = inject(CarritoEnPantalla);

  constructor() {
    recargarAlActualizarCatalogo();
    void this.fidelidad.cargar();
  }
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);

  protected readonly minimo = CANTIDAD_MINIMA;
  protected readonly maximo = CANTIDAD_MAXIMA;
  protected readonly lineas = computed<VistaLinea[]>(() => this.carrito.lineas().map(aVistaLinea));
  protected readonly subtotal = computed(() => enDolares(this.carrito.subtotal()));
  protected readonly resumen = this.carrito.resumen;
  /** F5b / D-95: sección «Por encargo». */
  protected readonly encargos = computed<VistaEncargo[]>(() => this.carrito.encargos().map(aVistaEncargo));
  protected readonly secciones = this.carrito.secciones;
  protected readonly subtotalEncargos = computed(() => enDolares(this.secciones().encargo.subtotal));
  /**
   * D-137: promoción por productos iguales (estimada; la confirma el servidor). D-173: stock
   * 10 %, revista 5 % y revista 2x1 o SET 2 %, solo en la 2.ª unidad de la misma línea.
   */
  private readonly lineasPromocion = computed<LineaParaPromocion[]>(() => [
    ...this.carrito
      .lineas()
      .filter((l) => l.disponible)
      .map((l): LineaParaPromocion => ({ precio: l.precioActual, cantidad: l.item.cantidad, origen: 'STOCK' })),
    ...this.carrito
      .encargos()
      .filter((e) => e.disponible)
      .map(
        (e): LineaParaPromocion => ({
          precio: e.precioActual,
          cantidad: e.item.cantidad,
          origen: origenDeEncargo(e.item.codigos, e.item.dosPorUno),
        }),
      ),
  ]);
  private readonly descuentoPromocionEstimado = computed(() => descuentoPromociones(this.lineasPromocion()));
  protected readonly descuentoPromo = computed(() => enDolares(this.descuentoPromocionEstimado()));
  /** El producto del ejemplo de «Entiende el desct. por promo»: el primero disponible del carrito. */
  protected readonly ejemploPromo = computed(() => {
    const stock = this.carrito.lineas().find((l) => l.disponible);
    if (stock) return { nombre: stock.item.nombre, precio: stock.precioActual, origen: 'STOCK' as const };
    const encargo = this.carrito.encargos().find((e) => e.disponible);
    if (encargo) {
      return {
        nombre: encargo.item.nombre,
        precio: encargo.precioActual,
        origen: origenDeEncargo(encargo.item.codigos, encargo.item.dosPorUno),
      };
    }
    return null;
  });
  protected readonly verPromo = signal(false);
  /** Total con la promoción (antes del premio de fidelidad). */
  private readonly totalConPromocion = computed(() =>
    this.carrito.total().restarHastaCero(this.descuentoPromocionEstimado()),
  );
  protected readonly total = computed(() => enDolares(this.totalConPromocion().sumar(this.costoEntrega())));
  protected readonly vacio = computed(() => this.lineas().length === 0 && this.encargos().length === 0);
  protected readonly avisoPorEncargo = AVISO_POR_ENCARGO;
  /** APP-02: productos distintos que sobran para el límite del servidor; 0 si cabe todo. */
  protected readonly sobranProductos = computed(() =>
    Math.max(
      0,
      this.carrito.lineas().filter((l) => l.disponible).length +
        this.carrito.encargos().filter((e) => e.disponible).length -
        LINEAS_MAXIMAS,
    ),
  );
  protected readonly lineasMaximas = LINEAS_MAXIMAS;
  private readonly pedidos = inject(PedidosEnPantalla);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly router = inject(Router);
  /** D-117: nota opcional para el Vendedor. */
  protected readonly nota = signal('');
  protected readonly creando = signal(false);
  private readonly gestorSesion = inject(GestorSesion);
  /** D-184: entregas solo en Ecuador. */
  protected readonly celularDeOtroPais = signal(false);
  protected readonly opcionesQuienRecibe = [
    { etiqueta: 'Yo', valor: false },
    { etiqueta: 'Otra persona', valor: true },
  ];
  protected readonly paraOtra = signal(false);
  protected readonly recibe = signal<Destinatario>({ nombre: '', telefono: '', ciudad: '' });
  private readonly revisarRecibe = signal(false);
  protected readonly errorRecibe = computed(() =>
    this.paraOtra() && this.revisarRecibe() ? erroresDestinatario(this.recibe()) : null,
  );

  /** D-195: se elige siempre; no hay una marcada para no cobrar un delivery sin querer. */
  protected readonly estadoDelivery = inject(EstadoDelivery);
  protected readonly entrega = signal<FormularioEntrega>(ENTREGA_VACIA);
  protected readonly opcionesEntrega: { etiqueta: string; valor: TipoEntrega }[] = [
    { etiqueta: 'Retiro', valor: 'RETIRO' },
    { etiqueta: 'Delivery', valor: 'DELIVERY' },
    { etiqueta: 'Encomienda', valor: 'ENCOMIENDA' },
  ];
  protected readonly opcionesDireccion = [
    { etiqueta: 'Escribir dirección', valor: false },
    { etiqueta: 'Enviar ubicación', valor: true },
  ];
  protected readonly costoEntrega = computed(() => costoDeEntrega(this.entrega().tipo, this.estadoDelivery.delivery()));
  protected readonly costoDelivery = computed(() => `$${this.estadoDelivery.delivery().costo}`);
  protected readonly ciudadDelivery = computed(() => this.estadoDelivery.delivery().ciudad);
  private readonly revisarEntrega = signal(false);
  protected readonly errorEntrega = computed(() =>
    this.revisarEntrega()
      ? erroresEntrega(this.entrega(), this.estadoDelivery.delivery(), this.paraOtra() ? this.recibe().ciudad : null)
      : null,
  );

  protected cambiarEntrega(cambio: Partial<FormularioEntrega>): void {
    this.entrega.update((actual) => ({ ...actual, ...cambio }));
  }

  /** Al elegir encomienda para otra persona, el destino empieza con la ciudad que ya escribió. */
  protected elegirEntrega(tipo: TipoEntrega): void {
    const destino = this.entrega().destino || (this.paraOtra() ? this.recibe().ciudad : '');
    this.cambiarEntrega({ tipo, ...(tipo === 'ENCOMIENDA' ? { destino } : {}) });
  }

  protected cambiarRecibe(cambio: Partial<Destinatario>): void {
    this.recibe.update((actual) => ({ ...actual, ...cambio }));
  }
  protected readonly notaDosPorUno = NOTA_DOS_POR_UNO;
  /** Producto con una acción en curso (evita el doble toque). */
  protected readonly ocupado = signal<string | null>(null);

  ionViewWillEnter(): void {
    this.celularDeOtroPais.set(!(this.gestorSesion.actual()?.usuario.telefono ?? '+593').startsWith('+593'));
    void this.carrito.recargar();
    void this.fidelidad.cargar();
    void this.estadoDelivery.cargar();
  }

  /** FID (D-99): con un premio disponible, el Cliente elige usarlo o guardarlo para después. */
  protected readonly fidelidad = inject(EstadoFidelidad);
  protected readonly opcionesPremio = [
    { etiqueta: 'Usar mi premio', valor: true },
    { etiqueta: 'Guardarlo para después', valor: false },
  ];
  protected readonly usarPremio = signal(true);
  private readonly unidadesConPrecio = computed<UnidadesConPrecio[]>(() => [
    ...this.carrito
      .lineas()
      .filter((l) => l.disponible)
      .map((l) => ({ precio: l.precioActual, cantidad: l.item.cantidad })),
    ...this.carrito
      .encargos()
      .filter((e) => e.disponible)
      .map((e) => ({ precio: e.precioActual, cantidad: e.item.cantidad })),
  ]);
  /** D-100, solo para mostrar: el descuento final lo calcula el servidor al recibir el pedido. */
  protected readonly ahorroEstimado = computed(() => descuentoEstimado(this.unidadesConPrecio()));
  protected readonly textoPremio = computed(() => textoPremio(this.unidadesConPrecio()));
  protected readonly aplicaPremio = computed(
    () => this.fidelidad.premioDisponible() && this.usarPremio() && !this.ahorroEstimado().esCero(),
  );
  protected readonly ahorro = computed(() => enDolares(this.ahorroEstimado()));
  protected readonly totalConPremio = computed(() =>
    // D-137: primero la promoción y luego el premio (calculado sobre el precio completo, D-100).
    enDolares(this.totalConPromocion().restarHastaCero(this.ahorroEstimado()).sumar(this.costoEntrega())),
  );

  protected textoUnidades(unidades: number): string {
    return unidades === 1 ? '1 unidad' : `${unidades} unidades`;
  }

  /**
   * Cambios de cantidad en fila: cada uno se guarda después del anterior, así el último toque es el
   * que queda. El control no se desactiva mientras guarda: si se desactiva, PrimeNG no recibe el
   * «soltar» del botón − / + y sigue sumando solo.
   */
  private colaCantidades: Promise<void> = Promise.resolve();

  protected cambiarCantidad(linea: VistaLinea, valor: number | string | null): Promise<void> {
    const cantidad = typeof valor === 'number' ? valor : Number(valor);
    if (!Number.isFinite(cantidad) || cantidad === linea.cantidad) return this.colaCantidades;
    this.colaCantidades = this.colaCantidades.then(() => this.guardarCantidad(linea.id, cantidad));
    return this.colaCantidades;
  }

  private async guardarCantidad(id: string, cantidad: number): Promise<void> {
    try {
      await this.carrito.cambiarCantidad(id, cantidad);
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo actualizar el carrito',
        detail: 'Inténtalo de nuevo.',
        life: 5000,
      });
    }
  }

  protected cambiarCantidadEncargo(encargo: VistaEncargo, valor: number | string | null): Promise<void> {
    const cantidad = typeof valor === 'number' ? valor : Number(valor);
    if (!Number.isFinite(cantidad) || cantidad === encargo.cantidad) return this.colaCantidades;
    this.colaCantidades = this.colaCantidades.then(() => this.guardarCantidadEncargo(encargo.id, cantidad));
    return this.colaCantidades;
  }

  private async guardarCantidadEncargo(clave: string, cantidad: number): Promise<void> {
    try {
      await this.carrito.cambiarCantidadEncargo(clave, cantidad);
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo actualizar el carrito',
        detail: 'Inténtalo de nuevo.',
        life: 5000,
      });
    }
  }

  protected confirmarEliminarEncargo(encargo: VistaEncargo): void {
    this.confirmacion.confirm({
      key: 'carrito',
      header: '¿Quitar del carrito?',
      message: `Se quitará «${encargo.nombre}» (${encargo.codigos}) de tu carrito.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.eliminarEncargo(encargo),
    });
  }

  private async eliminarEncargo(encargo: VistaEncargo): Promise<void> {
    const hecho = await this.ejecutar(encargo, () => this.carrito.eliminarEncargo(encargo.id));
    if (hecho) {
      this.mensajes.add({
        severity: 'info',
        summary: 'Producto quitado',
        detail: `«${encargo.nombre}» salió de tu carrito.`,
        life: 3000,
      });
    }
  }

  /** RF-PED-01: confirma y crea el pedido con lo disponible del carrito (D-95). */
  protected confirmarCrearPedido(): void {
    this.revisarRecibe.set(true);
    this.revisarEntrega.set(true);
    if (this.errorRecibe() !== null) {
      this.mensajes.add({
        severity: 'warn',
        summary: 'Faltan datos de quien recibe',
        detail: 'Completa su nombre, su celular de Ecuador y la ciudad.',
        life: 5000,
      });
      return;
    }
    if (this.errorEntrega() !== null) {
      this.mensajes.add({
        severity: 'warn',
        summary: 'Falta cómo recibes tu pedido',
        detail: Object.values(this.errorEntrega() ?? {})[0],
        life: 5000,
      });
      return;
    }
    this.confirmacion.confirm({
      key: 'carrito',
      header: '¿Crear el pedido?',
      message: this.aplicaPremio()
        ? `Se enviará a tu vendedor con tu premio de fidelidad: total estimado ${this.totalConPremio()} (ahorras ${this.ahorro()}). Los productos no disponibles se quedan en el carrito.`
        : `Se enviará a tu vendedor con un total de ${this.total()}. Los productos no disponibles se quedan en el carrito.`,
      icon: 'pi pi-send',
      acceptLabel: 'Crear pedido',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.crearPedido(),
    });
  }

  private async crearPedido(): Promise<void> {
    if (this.creando()) return;
    this.creando.set(true);
    const elegida = limpiarEntrega(this.entrega());
    try {
      const enLinea = await this.conectividad.estaConectado().catch(() => false);
      const pedido = await this.pedidos.crear(
        this.nota(),
        this.aplicaPremio(),
        this.paraOtra() ? limpiarDestinatario(this.recibe()) : null,
        elegida === null ? null : { elegida, costo: this.costoEntrega() },
      );
      this.nota.set('');
      this.paraOtra.set(false);
      this.recibe.set({ nombre: '', telefono: '', ciudad: '' });
      this.revisarRecibe.set(false);
      this.entrega.set(ENTREGA_VACIA);
      this.revisarEntrega.set(false);
      // El premio queda reservado (o no) al llegar al servidor: el álbum se vuelve a consultar.
      void this.fidelidad.cargar();
      this.mensajes.add(
        enLinea
          ? { severity: 'success', summary: 'Pedido creado', detail: 'Lo estamos enviando a tu vendedor.', life: 4000 }
          : {
              severity: 'warn',
              summary: 'Pedido guardado sin conexión',
              detail: 'Se enviará solo cuando vuelva el internet. Aún no está garantizado.',
              life: 6000,
            },
      );
      // F9 (D-143): el detalle invita a enviar el pedido por WhatsApp.
      await this.router.navigate(['/pedidos', pedido.clave], { queryParams: { nuevo: 1 } });
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo crear el pedido',
        detail: 'Revisa que tu carrito tenga productos disponibles e inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.creando.set(false);
    }
  }

  protected confirmarEliminar(linea: VistaLinea): void {
    this.confirmacion.confirm({
      key: 'carrito',
      header: '¿Quitar del carrito?',
      message: `Se quitará «${linea.nombre}» de tu carrito.`,
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.eliminar(linea),
    });
  }

  protected async moverAGuardados(linea: VistaLinea): Promise<void> {
    const hecho = await this.ejecutar(linea, () => this.carrito.moverAGuardados(linea.id));
    if (hecho) {
      this.mensajes.add({
        severity: 'success',
        summary: 'Guardado para después',
        detail: `«${linea.nombre}» está ahora en Guardados.`,
        life: 3000,
      });
    }
  }

  private async eliminar(linea: VistaLinea): Promise<void> {
    const hecho = await this.ejecutar(linea, () => this.carrito.eliminar(linea.id));
    if (hecho) {
      this.mensajes.add({
        severity: 'info',
        summary: 'Producto quitado',
        detail: `«${linea.nombre}» salió de tu carrito.`,
        life: 3000,
      });
    }
  }

  private async ejecutar(linea: { readonly id: string }, accion: () => Promise<void>): Promise<boolean> {
    if (this.ocupado() !== null) return false;
    this.ocupado.set(linea.id);
    try {
      await accion();
      return true;
    } catch (error) {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo actualizar el carrito',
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
    Promise.all([this.local.actualizar(), this.carrito.recargar(), this.fidelidad.cargar()]).then(([ok]) => ok);
}
