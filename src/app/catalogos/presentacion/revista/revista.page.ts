import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonRefresher } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { Badge } from 'primeng/badge';
import { ButtonDirective } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Drawer } from 'primeng/drawer';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { map } from 'rxjs';

import { CarritoEnPantalla } from '../../../carrito/presentacion/carrito-en-pantalla';
import { CodigoEncargo, paginaDeLaFoto } from '../../dominio/codigo-encargo';
import { BotonColocado, BotonPedir, paginaDeFoto, recorteDe } from '../../dominio/pedir-revista';
import { archivoParaCompartir, textoParaCompartir } from '../../dominio/compartir-pagina';
import { CompartirPagina } from '../../aplicacion/puertos/compartir-pagina.puerto';
import { CompartirPaginaCapacitor } from '../../infraestructura/compartir-pagina.capacitor';
import { paginasDelPliego, pliegoDe, textoPliego } from '../../dominio/libro-revista';
import { limitarPagina } from '../../dominio/revista';
import { AgregadoExitoComponent, AgregadoRevista } from './agregado-exito.component';
import { EstadoRevista } from './estado-revista';
import { LaminaRevistaComponent } from './lamina-revista.component';
import { LibroRevistaComponent } from './libro-revista.component';
import { MarcasRevistaComponent } from './marcas-revista.component';
import { ProductosPaginaComponent } from './productos-pagina.component';
import { TarjetaPedirComponent } from './tarjeta-pedir.component';
import { VistaRapidaComponent } from './vista-rapida.component';
import { RecargarDirective } from '../../../compartido/presentacion/recargar/recargar.directive';
import { SenalRecargarComponent } from '../../../compartido/presentacion/recargar/senal-recargar.component';

/** Celular parado: la revista se gira para verla acostada (D-177). */
const CELULAR_PARADO = '(orientation: portrait) and (max-width: 767px)';
/** Páginas antes y después de las que se ven que se van descargando (las hojas de al lado). */
const PAGINAS_CERCA = 3;

/**
 * Revista interactiva del Cliente (D-119; REV2; D-177): una revista abierta a dos páginas cuyas hojas
 * se pasan con el dedo; con el celular parado se gira sola para verse acostada. Arriba van una pestaña
 * por marca, los productos de las páginas que se ven y el contador (abre todas las páginas, «Ir a la
 * página» y la búsqueda por código). Sobre la foto de cada producto hay un solo botón con la manito que
 * se despliega en «Pedir» (nunca uno encima de otro). El botón y la lista de productos abren la
 * tarjeta flotante del producto; «Ver detalle» abre la ficha completa (tonos, SET, cantidad). Al
 * agregar aparece «¡Agregado con éxito!».
 */
@Component({
  selector: 'app-revista',
  imports: [
    IonContent,
    IonRefresher,
    RecargarDirective,
    SenalRecargarComponent,
    FormsModule,
    RouterLink,
    Badge,
    ButtonDirective,
    Dialog,
    Drawer,
    InputText,
    Message,
    Skeleton,
    LaminaRevistaComponent,
    LibroRevistaComponent,
    MarcasRevistaComponent,
    ProductosPaginaComponent,
    TarjetaPedirComponent,
    VistaRapidaComponent,
    AgregadoExitoComponent,
  ],
  templateUrl: './revista.page.html',
  styleUrl: './revista.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EstadoRevista],
})
export class RevistaPage implements OnInit {
  protected readonly estado = inject(EstadoRevista);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly destroyRef = inject(DestroyRef);
  private readonly compartidor: CompartirPagina = inject(CompartirPaginaCapacitor);

  private readonly recarga = viewChild(RecargarDirective);

  protected readonly id = toSignal(this.ruta.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });

  /** Una de las páginas que se ven: la que se buscó o la de la izquierda. */
  protected readonly pagina = signal(1);
  protected readonly aLaVista = computed(() => paginasDelPliego(pliegoDe(this.pagina()), this.estado.total()));
  protected readonly cuantosProductos = computed(() =>
    this.aLaVista().reduce((suma, numero) => suma + this.estado.colocados(numero).length, 0),
  );
  protected readonly verProductos = signal(false);
  protected readonly acercada = signal(false);
  protected readonly actualizando = signal(false);
  private readonly celularParado = signal(false);
  /** D-177: Safari del iPhone no deja que una página gire la pantalla; se gira el contenido. */
  protected readonly girada = computed(() => this.celularParado() && this.estado.carga() === 'lista');
  protected readonly verPaginas = signal(false);
  protected irA = '';
  protected codigo = '';
  protected readonly buscandoCodigo = signal(false);
  /** El producto cuya ficha completa está abierta. */
  protected readonly tarjeta = signal<BotonPedir | null>(null);
  /** REV2: el producto cuya tarjeta flotante está abierta. */
  protected readonly rapida = signal<BotonPedir | null>(null);
  protected readonly agregandoRapido = signal(false);
  /** REV2: lo último que se agregó, para el aviso «¡Agregado con éxito!». */
  protected readonly exito = signal<AgregadoRevista | null>(null);
  /** REV2: páginas que ya se vieron: sus botones ya se desplegaron en «Pedir». */
  protected readonly vistas = signal<ReadonlySet<number>>(new Set());
  protected readonly contadorCarrito = this.carrito.contador;
  protected readonly contador = computed(() => `${textoPliego(this.pagina(), this.estado.total())} / ${this.estado.total()}`);

  constructor() {
    this.vigilarGiro();
    // Se descargan las páginas que se ven y las de al lado, y se despliegan los «Pedir» de las que se ven.
    effect(() => {
      if (this.estado.carga() !== 'lista') return;
      const visibles = this.aLaVista();
      // Los códigos llegan después que las páginas: al llegar se piden las fotos que salen de otra página.
      this.estado.codigos();
      untracked(() => this.prepararPaginas(visibles));
    });
    // Recuerda la página en la dirección, para volver a ella (y para saltar desde otra pantalla).
    effect(() => {
      if (this.estado.carga() !== 'lista') return;
      const pagina = this.pagina();
      void this.router.navigate([], { relativeTo: this.ruta, queryParams: { pagina }, replaceUrl: true });
    });
  }

  ngOnInit(): void {
    const inicial = Number(this.ruta.snapshot.queryParamMap.get('pagina') ?? 1);
    let primera = true;
    // REV2: la misma pantalla sirve para todas las marcas; al cambiar de pestaña se carga la otra.
    this.ruta.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((parametros) => {
      const id = parametros.get('id') ?? '';
      const desde = primera ? inicial : 1;
      primera = false;
      this.vistas.set(new Set());
      this.pagina.set(1);
      void this.estado.cargar(id).then(() => {
        this.pagina.set(limitarPagina(desde, this.estado.total()));
      });
    });
  }

  protected recargar(): void {
    void this.estado.cargar(this.id());
  }

  /** Los avisos (`p-toast`) viven fuera de esta pantalla: se giran con una clase en `body`. */
  private vigilarGiro(): void {
    const consulta = globalThis.matchMedia?.(CELULAR_PARADO);
    if (consulta === undefined) return;
    const revisar = () => {
      // El teclado achica la pantalla y puede parecer que el celular se acostó.
      if (document.activeElement instanceof HTMLInputElement) return;
      this.celularParado.set(consulta.matches);
    };
    // Al salir de un campo, el foco cambia después del evento.
    const alSalirDeCampo = () => setTimeout(revisar);
    revisar();
    consulta.addEventListener('change', revisar);
    document.addEventListener('focusout', alSalirDeCampo);
    effect(() => {
      document.body.classList.toggle('revista-girada', this.girada());
    });
    this.destroyRef.onDestroy(() => {
      consulta.removeEventListener('change', revisar);
      document.removeEventListener('focusout', alSalirDeCampo);
      document.body.classList.remove('revista-girada');
    });
  }

  private prepararPaginas(visibles: readonly number[]): void {
    this.vistas.update((vistas) => new Set([...vistas, ...visibles]));
    const [primera = 1] = visibles;
    const ultima = visibles[visibles.length - 1] ?? primera;
    const cerca = Array.from({ length: PAGINAS_CERCA }, (_, i) => [ultima + 1 + i, primera - 1 - i]).flat();
    for (const numero of [...visibles, ...cerca]) void this.estado.pedir(numero, 'grande');
    // D-169: la página de donde sale la foto de un producto repetido (la bolsa de regalo).
    for (const numero of visibles) {
      for (const boton of this.estado.botones(numero)) this.pedirFoto(boton);
    }
  }

  /** D-169: la foto de la ficha puede salir de otra página: se descarga si no está. */
  private pedirFoto(boton: BotonPedir): void {
    const pagina = paginaDeFoto(boton);
    if (pagina !== boton.pagina) void this.estado.pedir(pagina, 'grande');
  }

  protected readonly paginaDeFoto = paginaDeFoto;
  protected readonly paginaDeLaFoto = paginaDeLaFoto;
  /** D-169: la imagen grande de cualquier página (para las fotos que salen de otra). */
  protected readonly imagenGrande = (pagina: number): string | null => this.estado.imagen(pagina, 'grande');

  protected abrirPaginas(): void {
    this.verPaginas.set(true);
    void this.estado.pedirMiniaturas(this.pagina());
  }

  protected elegirMiniatura(numero: number): void {
    this.verPaginas.set(false);
    this.pagina.set(numero);
  }

  protected async actualizar(): Promise<void> {
    this.actualizando.set(true);
    try {
      await this.recarga()?.ejecutar();
    } finally {
      this.actualizando.set(false);
    }
  }

  protected irAPagina(): void {
    const numero = Number(this.irA);
    if (!Number.isInteger(numero) || numero < 1 || numero > this.estado.total()) {
      this.mensajes.add({
        severity: 'warn',
        summary: 'Esa página no existe',
        detail: `Escribe un número del 1 al ${this.estado.total()}.`,
        life: 3000,
      });
      return;
    }
    this.irA = '';
    this.elegirMiniatura(numero);
  }

  protected async buscarCodigo(): Promise<void> {
    const texto = this.codigo.trim();
    if (texto.length === 0) return;
    this.buscandoCodigo.set(true);
    try {
      const numero = await this.estado.paginaDeCodigo(texto);
      if (numero === null || numero > this.estado.total()) {
        this.mensajes.add({
          severity: 'warn',
          summary: 'No encontramos ese código',
          detail: 'Revisa el número o búscalo en otra revista.',
          life: 4000,
        });
        return;
      }
      this.codigo = '';
      this.elegirMiniatura(numero);
    } finally {
      this.buscandoCodigo.set(false);
    }
  }

  /**
   * D-140: envía la imagen de la página por WhatsApp con un texto (catálogo, página, códigos y
   * precios). Compartir no crea pedidos ni cambia estados (RN-05).
   */
  protected async compartirPagina(numero: number, colocados: readonly BotonColocado[]): Promise<void> {
    const url = this.estado.imagen(numero, 'grande');
    if (url === null) return;
    const texto = textoParaCompartir(this.estado.catalogo()?.nombre ?? null, numero, colocados.map((c) => c.boton));
    try {
      await this.compartidor.compartir(url, texto, archivoParaCompartir(numero));
    } catch {
      this.mensajes.add({ severity: 'warn', summary: 'No se pudo enviar la página', detail: 'Inténtalo de nuevo.' });
    }
  }

  /** REV2: «Pedir» o un producto de la página abren la tarjeta flotante. */
  protected abrirTarjeta(boton: BotonPedir): void {
    this.pedirFoto(boton);
    this.verProductos.set(false);
    this.rapida.set(boton);
  }

  /** La ficha completa, para elegir tono, talla, la otra parte del SET o la cantidad. */
  protected verDetalle(boton: BotonPedir): void {
    this.rapida.set(null);
    this.tarjeta.set(boton);
  }

  /**
   * «Lo quiero en mi pedido» en la tarjeta flotante: un producto de una sola opción se agrega de una
   * vez (una unidad); si hay que elegir algo (tonos, tallas, un SET o el 2.º de una oferta 2x1), abre la ficha completa.
   */
  protected async loQuiero(boton: BotonPedir): Promise<void> {
    const [unica, ...otras] = boton.opciones;
    if (unica === undefined || otras.length > 0 || unica.combinacion !== null || unica.dosPorUno) {
      this.verDetalle(boton);
      return;
    }
    this.agregandoRapido.set(true);
    try {
      const resultado = await this.carrito.agregarEncargo(unica, null, 1);
      if (resultado === 'maximo') {
        this.mensajes.add({
          severity: 'warn',
          summary: 'Llegaste al máximo',
          detail: 'Ya tienes en tu pedido el máximo de unidades de este producto.',
          life: 4000,
        });
        return;
      }
      this.alAgregar(boton, unica, 1);
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo agregar a tu pedido',
        detail: 'No se pudo guardar en el celular. Inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.agregandoRapido.set(false);
    }
  }

  /** RNF-12: se agregó al pedido; se cierran la tarjeta y la ficha y aparece el aviso. */
  protected alAgregar(boton: BotonPedir, codigo: CodigoEncargo, cantidad: number): void {
    this.rapida.set(null);
    this.tarjeta.set(null);
    this.exito.set({ codigo, cantidad, recorte: recorteDe(boton, codigo) });
  }

  protected revisarPedido(): void {
    this.exito.set(null);
    void this.router.navigate(['/carrito']);
  }

  protected cerrarTarjeta(): void {
    this.tarjeta.set(null);
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.estado.refrescar();
}
