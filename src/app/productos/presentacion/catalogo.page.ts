import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonFooter, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { ButtonDirective } from 'primeng/button';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { skip } from 'rxjs';

import { AccionesProducto } from '../../carrito/presentacion/acciones-producto';
import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { ErrorSinConexion } from '../../compartido/dominio/error-api';
import { BandaMarcaComponent } from '../../compartido/presentacion/banda-marca/banda-marca.component';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { CirculoMarcaComponent } from '../../compartido/presentacion/circulo-marca/circulo-marca.component';
import { HojaProductoComponent } from '../../compartido/presentacion/hoja-producto/hoja-producto.component';
import { TarjetaProductoComponent } from '../../compartido/presentacion/tarjeta-producto/tarjeta-producto.component';
import { VistaMarca, VistaProducto } from '../../compartido/presentacion/vistas';
import { ConsultarMarcas } from '../aplicacion/casos-uso/consultar-marcas.caso-uso';
import { ConsultarProductos } from '../aplicacion/casos-uso/consultar-productos.caso-uso';
import {
  FiltroProductos,
  hayFiltros,
  hayMasProductos,
  LARGO_MAXIMO_BUSQUEDA,
  SIN_FILTROS,
} from '../dominio/consulta';
import { Marca } from '../dominio/marca';
import { Producto } from '../dominio/producto';
import { EstadoCatalogoLocal } from './estado-catalogo-local';
import { aVistaMarca, aVistaProducto } from './vista-producto';

/** Espera tras la última tecla antes de pedir la búsqueda al servidor (RF-CAT-03). */
export const RETARDO_BUSQUEDA_MS = 350;

export const MENSAJE_SIN_CONEXION =
  'Conéctate a internet una vez para descargar el catálogo; después podrás verlo sin conexión.';

/** Evento de `ion-refresher` (deslizar hacia abajo para actualizar, D-81). */
interface EventoRefresco {
  readonly target: { complete(): void };
}

type Estado = 'cargando' | 'listo' | 'error' | 'sinConexion';

/** Parámetro de la ruta `/catalogo?marca=<id>` (accesos desde Inicio). */
const PARAMETRO_MARCA = 'marca';
const PATRON_ID_MARCA = /^[\w-]{1,64}$/;

/**
 * Explorar: catálogo en línea con búsqueda, círculos de marca, banner de la marca elegida y
 * rejilla de tarjetas; el detalle se abre en una hoja inferior (RF-CAT-03, RF-CAT-05, D-41,
 * D-43). El servidor solo entrega al Cliente los productos disponibles (D-65): no hay filtro
 * de disponibilidad. Pide al servidor; el catálogo en SQLite y sin conexión llega en la
 * Fase 4. No calcula precios, estados ni disponibilidad: los muestra como los entrega el
 * servidor (RN-07, RN-09).
 */
@Component({
  selector: 'app-catalogo',
  imports: [
    IonContent,
    IonFooter,
    IonRefresher,
    IonRefresherContent,
    ConfirmDialog,
    FormsModule,
    ButtonDirective,
    IconField,
    InputIcon,
    InputText,
    Message,
    Skeleton,
    BandaMarcaComponent,
    BarraPestanasComponent,
    CirculoMarcaComponent,
    HojaProductoComponent,
    TarjetaProductoComponent,
  ],
  templateUrl: './catalogo.page.html',
  styleUrl: './catalogo.page.scss',
  providers: [ConfirmationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogoPage implements OnInit {
  protected readonly local = inject(EstadoCatalogoLocal);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);
  private readonly consultarProductos = inject(ConsultarProductos);
  private readonly consultarMarcas = inject(ConsultarMarcas);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ruta = inject(ActivatedRoute);

  protected readonly largoMaximoBusqueda = LARGO_MAXIMO_BUSQUEDA;
  protected readonly mensajeSinConexion = MENSAJE_SIN_CONEXION;
  protected readonly esqueletos = [1, 2, 3, 4];

  /** Producto abierto en la hoja inferior; se conserva al cerrar para la animación. */
  /** F5: agregar al carrito y guardar desde el detalle (RF-CAR-01, RF-CAR-05). */
  protected readonly acciones = inject(AccionesProducto);
  protected readonly seleccionado = signal<VistaProducto | null>(null);
  protected readonly hojaAbierta = signal(false);

  protected readonly marcas = signal<readonly Marca[]>([]);
  protected readonly productos = signal<readonly Producto[]>([]);
  protected readonly total = signal(0);
  protected readonly estado = signal<Estado>('cargando');
  protected readonly cargandoMas = signal(false);
  protected readonly errorAlCargarMas = signal(false);
  protected readonly enLinea = signal(true);

  // Filtros. La búsqueda tiene un texto de la caja (inmediato) y uno aplicado (con retardo).
  protected readonly marcaId = signal<string | null>(null);
  protected readonly textoBusqueda = signal('');
  private readonly busquedaAplicada = signal('');

  private readonly filtro = computed<FiltroProductos>(() => ({
    marcaId: this.marcaId(),
    busqueda: this.busquedaAplicada(),
    disponibilidad: null,
  }));
  protected readonly conFiltros = computed(() => hayFiltros(this.filtro()));
  protected readonly hayMas = computed(() => hayMasProductos(this.productos().length, this.total()));
  protected readonly vistaMarcas = computed<readonly VistaMarca[]>(() => this.marcas().map(aVistaMarca));
  /** Marca elegida: su banner (RF-CAT-05, D-43). */
  protected readonly cabecera = computed<VistaMarca | null>(
    () => this.vistaMarcas().find((m) => m.id === this.marcaId()) ?? null,
  );
  protected readonly vistaProductos = computed<readonly VistaProducto[]>(() =>
    this.productos().map(aVistaProducto),
  );
  protected readonly resumen = computed(() => {
    const total = this.total();
    return `${total} ${total === 1 ? 'producto' : 'productos'}`;
  });

  private readonly centinela = viewChild<ElementRef<HTMLElement>>('centinela');
  private observador: IntersectionObserver | null = null;
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | null = null;
  /** Descarta respuestas de consultas anteriores si el Cliente cambió los filtros. */
  private secuencia = 0;
  /** Última página cargada de la consulta en curso. */
  private paginaActual = 1;

  constructor() {
    // F4: tras cada descarga del catálogo se vuelve a leer de SQLite (D-81).
    let versionVista = this.local.version();
    effect(() => {
      const version = this.local.version();
      if (version === versionVista) return;
      versionVista = version;
      void this.reintentarSilencioso();
    });
    // Carga automática al llegar al final de la lista (el botón «Ver más» es el respaldo).
    effect(() => {
      const elemento = this.centinela()?.nativeElement;
      this.productos(); // vuelve a observar tras cada página para revisar si sigue visible
      this.observador?.disconnect();
      if (elemento && this.observador) this.observador.observe(elemento);
    });
    this.destroyRef.onDestroy(() => {
      this.observador?.disconnect();
      if (this.temporizadorBusqueda !== null) clearTimeout(this.temporizadorBusqueda);
      this.secuencia++;
    });
  }

  ngOnInit(): void {
    if (typeof IntersectionObserver !== 'undefined') {
      this.observador = new IntersectionObserver((entradas) => {
        if (entradas.some((e) => e.isIntersecting)) void this.cargarMas();
      });
    }

    void this.conectividad
      .alCambiar((conectado) => {
        this.enLinea.set(conectado);
        if (!conectado) return;
        if (this.estado() === 'sinConexion' || this.estado() === 'error') void this.reintentar();
        else if (this.marcas().length === 0) void this.cargarMarcas();
      })
      .then((dejarDeOir) => this.destroyRef.onDestroy(dejarDeOir));

    // Acceso desde Inicio («Ver todo» o un círculo de marca): llega con la marca en la ruta.
    this.aplicarParametros(false);
    this.ruta.queryParamMap
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.aplicarParametros(true));

    void this.iniciar();
  }

  /** Lee la marca de la ruta; con `recargar` vuelve a pedir la lista. */
  private aplicarParametros(recargar: boolean): void {
    const marca = this.ruta.snapshot.queryParamMap.get(PARAMETRO_MARCA);
    if (marca === null && !recargar) return;
    const nuevaMarca = marca !== null && PATRON_ID_MARCA.test(marca) ? marca : null;
    if (nuevaMarca === this.marcaId()) return;
    this.marcaId.set(nuevaMarca);
    if (recargar) void this.cargarPrimeraPagina();
  }

  private async iniciar(): Promise<void> {
    this.enLinea.set(await this.conectividad.estaConectado());
    await Promise.all([this.cargarMarcas(), this.cargarPrimeraPagina()]);
  }

  private async cargarMarcas(): Promise<void> {
    try {
      this.marcas.set(await this.consultarMarcas.ejecutar());
    } catch {
      // Sin marcas no hay chips; el listado y su error se gestionan por separado.
    }
  }

  private async cargarPrimeraPagina(): Promise<void> {
    const consulta = ++this.secuencia;
    this.estado.set('cargando');
    this.errorAlCargarMas.set(false);
    this.cargandoMas.set(false);
    try {
      const pagina = await this.consultarProductos.ejecutar(this.filtro(), 1);
      if (consulta !== this.secuencia) return;
      this.productos.set(pagina.elementos);
      this.total.set(pagina.total);
      this.paginaActual = 1;
      this.estado.set('listo');
    } catch (error) {
      if (consulta !== this.secuencia) return;
      this.productos.set([]);
      this.total.set(0);
      this.estado.set(error instanceof ErrorSinConexion ? 'sinConexion' : 'error');
    }
  }

  protected async cargarMas(): Promise<void> {
    if (this.estado() !== 'listo' || this.cargandoMas() || !this.hayMas()) return;
    const consulta = this.secuencia;
    const siguiente = this.paginaActual + 1;
    this.cargandoMas.set(true);
    this.errorAlCargarMas.set(false);
    try {
      const pagina = await this.consultarProductos.ejecutar(this.filtro(), siguiente);
      if (consulta !== this.secuencia) return;
      const existentes = new Set(this.productos().map((p) => p.id));
      this.productos.update((actuales) => [
        ...actuales,
        ...pagina.elementos.filter((p) => !existentes.has(p.id)),
      ]);
      this.total.set(pagina.total);
      this.paginaActual = siguiente;
    } catch (error) {
      if (consulta !== this.secuencia) return;
      // Se conservan los productos ya cargados (no definitivos si no hay conexión, RN-07).
      this.errorAlCargarMas.set(true);
      if (error instanceof ErrorSinConexion) this.enLinea.set(false);
    } finally {
      if (consulta === this.secuencia) this.cargandoMas.set(false);
    }
  }

  protected reintentar(): Promise<void> {
    const faltanMarcas = this.marcas().length === 0 ? this.cargarMarcas() : Promise.resolve();
    return Promise.all([faltanMarcas, this.cargarPrimeraPagina()]).then(() => undefined);
  }

  /** Relee marcas y productos sin mostrar el esqueleto (los datos ya estaban en pantalla). */
  private async reintentarSilencioso(): Promise<void> {
    await this.cargarMarcas();
    if (this.estado() === 'listo') {
      const consulta = ++this.secuencia;
      try {
        const pagina = await this.consultarProductos.ejecutar(this.filtro(), 1);
        if (consulta !== this.secuencia) return;
        this.productos.set(pagina.elementos);
        this.total.set(pagina.total);
        this.paginaActual = 1;
      } catch {
        // Se conserva lo que ya se veía.
      }
    } else {
      await this.cargarPrimeraPagina();
    }
  }

  /** Deslizar hacia abajo: descarga el catálogo de nuevo (D-81). */
  protected async refrescar(evento: EventoRefresco): Promise<void> {
    try {
      if (!this.local.enLinea()) {
        this.mensajes.add({
          severity: 'warn',
          summary: 'Sin conexión',
          detail: 'Conéctate a internet para actualizar el catálogo.',
          life: 4000,
        });
        return;
      }
      const ok = await this.local.actualizar();
      if (!ok) {
        this.mensajes.add({
          severity: 'error',
          summary: 'No pudimos actualizar',
          detail: 'Sigues viendo el catálogo guardado. Inténtalo de nuevo en un momento.',
          life: 5000,
        });
      }
    } finally {
      evento.target.complete();
    }
  }

  /** D-80: con datos móviles (o sin saber la red) se pide confirmación antes de bajar todas. */
  protected async pedirFotosGrandes(): Promise<void> {
    if ((await this.conectividad.tipoConexion()) === 'wifi') {
      await this.descargarFotosGrandes();
      return;
    }
    this.confirmacion.confirm({
      key: 'fotos',
      header: '¿Descargar sin Wi-Fi?',
      message: `Se descargarán ${this.local.fotosGrandesPendientes()} fotos. Si usas datos móviles, se descontarán de tu plan.`,
      icon: 'pi pi-wifi',
      acceptLabel: 'Descargar',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.descargarFotosGrandes(),
    });
  }

  private async descargarFotosGrandes(): Promise<void> {
    try {
      const fallidas = await this.local.descargarFotosGrandes();
      this.mensajes.add(
        fallidas === 0
          ? { severity: 'success', summary: 'Fotos guardadas', detail: 'Ya puedes ver las fotos grandes sin conexión.', life: 4000 }
          : { severity: 'warn', summary: 'Faltaron algunas fotos', detail: `${fallidas} no se pudieron guardar. Inténtalo de nuevo con Wi-Fi.`, life: 5000 },
      );
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'Sin conexión',
        detail: 'Conéctate a internet para descargar las fotos.',
        life: 4000,
      });
    }
  }

  /** Tocar el círculo de la marca elegida la quita del filtro. */
  protected elegirMarca(id: string | null): void {
    const nueva = this.marcaId() === id ? null : id;
    if (this.marcaId() === nueva) return;
    this.marcaId.set(nueva);
    void this.cargarPrimeraPagina();
  }

  protected abrirDetalle(producto: VistaProducto): void {
    this.seleccionado.set(producto);
    this.hojaAbierta.set(true);
    // D-80: la foto grande se guarda en el celular al abrir el detalle.
    this.local.guardarFotoGrande(producto.imagenDetalleRemota ?? null);
  }

  /** Búsqueda con retardo: se pide al servidor cuando el Cliente deja de escribir. */
  protected escribirBusqueda(texto: string): void {
    this.textoBusqueda.set(texto);
    if (this.temporizadorBusqueda !== null) clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.temporizadorBusqueda = null;
      this.aplicarBusqueda();
    }, RETARDO_BUSQUEDA_MS);
  }

  private aplicarBusqueda(): void {
    const texto = this.textoBusqueda().trim();
    if (texto === this.busquedaAplicada()) return;
    this.busquedaAplicada.set(texto);
    void this.cargarPrimeraPagina();
  }

  /** CA-11: sin resultados, el Cliente puede limpiar los filtros con un toque. */
  protected limpiarFiltros(): void {
    if (this.temporizadorBusqueda !== null) clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = null;
    this.textoBusqueda.set('');
    this.busquedaAplicada.set(SIN_FILTROS.busqueda);
    this.marcaId.set(SIN_FILTROS.marcaId);
    void this.cargarPrimeraPagina();
  }

}
