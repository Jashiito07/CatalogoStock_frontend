import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';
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
import { limitarPagina } from '../../dominio/revista';
import { AgregadoExitoComponent, AgregadoRevista } from './agregado-exito.component';
import { EstadoRevista } from './estado-revista';
import { LaminaRevistaComponent } from './lamina-revista.component';
import { MarcasRevistaComponent } from './marcas-revista.component';
import { ObservarVisibleDirective } from './observar-visible.directive';
import { ProductosPaginaComponent } from './productos-pagina.component';
import { TarjetaPedirComponent } from './tarjeta-pedir.component';
import { VistaRapidaComponent } from './vista-rapida.component';

/** Cuánto antes de llegar a una página se empieza a descargar (una pantalla y media). */
export const MARGEN_DESCARGA = '150% 0px';
/** REV2: cuánto de la página debe verse para que sus botones se desplieguen en «Pedir». */
const VISTA_PARA_DESPLEGAR = 0.25;

/**
 * Revista interactiva del Cliente (D-119; REV2, D-132): como la revista digital de las marcas en el
 * celular, las páginas van una debajo de otra. Arriba, «Catálogos de <Mi negocio>» y una pestaña por
 * marca; abajo, un contador flotante que abre todas las páginas, «Ir a página» y la búsqueda por
 * código. Sobre la foto de cada producto hay un solo botón con la manito que se despliega en «Pedir»
 * (nunca uno encima de otro) y debajo de cada página, los productos de esa página. Ambos abren la
 * tarjeta flotante del producto; «Ver detalle» abre la ficha completa (tonos, SET, cantidad). Al
 * agregar aparece «¡Agregado con éxito!».
 */
@Component({
  selector: 'app-revista',
  imports: [
    IonContent,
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
    MarcasRevistaComponent,
    ObservarVisibleDirective,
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
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly compartidor: CompartirPagina = inject(CompartirPaginaCapacitor);

  private readonly feed = viewChild<ElementRef<HTMLElement>>('listaPaginas');

  protected readonly id = toSignal(this.ruta.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });

  /** La página que más se ve en pantalla (la del contador). */
  protected readonly pagina = signal(1);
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
  protected readonly contador = computed(() => `${this.pagina()} / ${this.estado.total()}`);
  protected readonly margenDescarga = MARGEN_DESCARGA;

  /** Cuánto se ve de cada página, para elegir la del contador. */
  private readonly visibles = new Map<number, number>();

  constructor() {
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
      this.visibles.clear();
      this.vistas.set(new Set());
      this.pagina.set(1);
      void this.estado.cargar(id).then(() => {
        const pagina = limitarPagina(desde, this.estado.total());
        afterNextRender(() => this.irAPaginaNumero(pagina, false), { injector: this.injector });
      });
    });
  }

  protected recargar(): void {
    void this.estado.cargar(this.id());
  }

  /** La página está cerca de la pantalla: se descarga (o se vuelve a descargar si se liberó). */
  protected alAcercar(numero: number, proporcion: number): void {
    if (proporcion <= 0) return;
    void this.estado.pedir(numero, 'grande');
    // D-169: la página de donde sale la foto de un producto repetido (la bolsa de regalo).
    for (const boton of this.estado.botones(numero)) this.pedirFoto(boton);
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

  /** Cambia el contador a la página que más se ve. */
  protected alVer(numero: number, proporcion: number): void {
    if (proporcion >= VISTA_PARA_DESPLEGAR && !this.vistas().has(numero)) {
      this.vistas.update((vistas) => new Set(vistas).add(numero));
    }
    if (proporcion > 0) this.visibles.set(numero, proporcion);
    else this.visibles.delete(numero);
    let mejor: number | null = null;
    let maximo = 0;
    for (const [n, p] of this.visibles) {
      if (p > maximo || (p === maximo && mejor !== null && n < mejor)) {
        mejor = n;
        maximo = p;
      }
    }
    if (mejor !== null) this.pagina.set(mejor);
  }

  protected abrirPaginas(): void {
    this.verPaginas.set(true);
    void this.estado.pedirMiniaturas(this.pagina());
  }

  protected elegirMiniatura(numero: number): void {
    this.verPaginas.set(false);
    this.irAPaginaNumero(numero, true);
  }

  protected arriba(): void {
    this.feed()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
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

  private irAPaginaNumero(numero: number, suave: boolean): void {
    const destino = this.feed()?.nativeElement.querySelector<HTMLElement>(`#revista-pagina-${numero}`);
    destino?.scrollIntoView?.({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
    this.pagina.set(numero);
  }
}
