import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
} from '@angular/core';

import { hojasCercanas, paginasDelPliego, pliegoDe, ultimoPliego } from '../../dominio/libro-revista';

/** Lo que tarda la hoja en pasar (igual que `--libro-paso` en el estilo). */
const DURACION_PASO_MS = 550;
/** Movimiento del dedo que ya no es un toque. */
const UMBRAL_ARRASTRE = 8;
/** Parte del recorrido desde la que la hoja se termina de pasar sola. */
const AVANCE_PARA_PASAR = 0.2;
/** Lo que acerca un toque. */
const AUMENTO = 2.2;
/** D-182: con dos dedos, hasta aquí; al soltar por debajo del mínimo vuelve a su tamaño. */
const AUMENTO_MAXIMO = 5;
const AUMENTO_MINIMO = 1.1;

interface Punto {
  readonly x: number;
  readonly y: number;
}

interface Zoom extends Punto {
  readonly escala: number;
}

/** Los dos dedos al empezar: su separación y el punto de la revista que queda entre ellos. */
interface Pellizco {
  readonly separacion: number;
  readonly escala: number;
  readonly ancla: Punto;
}

/**
 * D-177: la revista abierta («page flip»): dos páginas con el lomo en medio y hojas que se pasan con el
 * dedo, las flechas de la pantalla o las del teclado. Tocar una página la acerca; acercada, el dedo la
 * mueve y otro toque la aleja. Con dos dedos se agranda y se achica al gusto (D-182). El contenido de cada página llega en una plantilla con su número.
 */
@Component({
  selector: 'app-libro-revista',
  imports: [NgTemplateOutlet],
  templateUrl: './libro-revista.component.html',
  styleUrl: './libro-revista.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'alTeclear($event)' },
})
export class LibroRevistaComponent {
  readonly total = input.required<number>();
  readonly pagina = input.required<number>();
  /** La pantalla está girada 90° por la app: el dedo se mueve en los otros ejes. */
  readonly girada = input(false);
  readonly paginaCambiada = output<number>();
  readonly acercada = output<boolean>();

  protected readonly plantilla = contentChild.required<TemplateRef<{ $implicit: number }>>(TemplateRef);
  private readonly mesa = viewChild.required<ElementRef<HTMLElement>>('mesa');

  protected readonly pliego = computed(() => pliegoDe(this.pagina()));
  protected readonly ultimo = computed(() => ultimoPliego(this.total()));
  protected readonly hojas = computed(() => hojasCercanas(this.pliego(), this.total()));
  private readonly aLaVista = computed(() => new Set(paginasDelPliego(this.pliego(), this.total())));
  /** Ancho entre alto de las páginas; cambia con la primera imagen que llega. */
  protected readonly proporcion = signal(1400 / 1812);
  /** La hoja que se está pasando con el dedo y cuánto va (0 a 1). */
  protected readonly arrastre = signal<{ readonly hoja: number; readonly avance: number } | null>(null);
  /** La hoja que se mueve va encima de todas hasta que termina. */
  private readonly enMovimiento = signal<number | null>(null);
  protected readonly zoom = signal<Zoom | null>(null);
  protected readonly moviendoZoom = signal(false);

  /** La portada y la contraportada, solas, se ven en el centro. */
  protected readonly centrado = computed(() => {
    if (this.arrastre() !== null) return 0;
    if (this.pliego() === 0) return -25;
    return this.pliego() === this.ultimo() && this.total() % 2 === 0 ? 25 : 0;
  });
  protected readonly transformacion = computed(() => {
    const zoom = this.zoom();
    return zoom === null ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.escala})`;
  });

  private inicio: (Punto & { readonly zoom: Zoom | null }) | null = null;
  /** Dedos sobre la revista, en coordenadas del contenido desde su centro. */
  private readonly dedos = new Map<number, Punto>();
  private pellizco: Pellizco | null = null;
  private anterior: number | null = null;
  private reloj: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.reloj));
    // `load` no sube por el árbol: se escucha en captura para conocer la forma real de las páginas.
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.addEventListener('load', (e) => this.alCargar(e), true);
    effect(() => {
      const pliego = this.pliego();
      untracked(() => {
        if (this.anterior !== null && Math.abs(pliego - this.anterior) === 1) {
          this.levantar(Math.min(pliego, this.anterior));
        }
        this.anterior = pliego;
        this.cambiarZoom(null);
      });
    });
    // Al girar el celular cambian las medidas: el acercamiento ya no apunta a lo mismo.
    effect(() => {
      this.girada();
      untracked(() => this.cambiarZoom(null));
    });
  }

  protected angulo(hoja: number): number {
    const arrastre = this.arrastre();
    if (arrastre?.hoja === hoja) return -180 * arrastre.avance;
    return hoja < this.pliego() ? -180 : 0;
  }

  protected altura(hoja: number): number {
    if (this.enMovimiento() === hoja) return 100;
    return 50 - Math.abs(hoja - this.pliego());
  }

  protected seVe(pagina: number): boolean {
    return this.aLaVista().has(pagina);
  }

  protected pasar(sentido: 1 | -1): void {
    const pliego = this.pliego() + sentido;
    if (pliego < 0 || pliego > this.ultimo()) return;
    this.paginaCambiada.emit(Math.max(1, pliego * 2));
  }

  protected alTeclear(evento: KeyboardEvent): void {
    if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
    // Con una ventana abierta (o escribiendo), las flechas no son para la revista.
    if (document.querySelector('.p-dialog, .p-drawer') !== null) return;
    if (evento.target instanceof HTMLInputElement) return;
    this.pasar(evento.key === 'ArrowRight' ? 1 : -1);
  }

  protected alTocar(evento: PointerEvent): void {
    // El primer dedo empieza de cero: así no quedan dedos perdidos de un gesto anterior.
    if (evento.isPrimary) {
      this.dedos.clear();
      this.pellizco = null;
    }
    if (this.dedos.size >= 2) return;
    this.dedos.set(evento.pointerId, this.desdeElCentro(evento));
    if (!evento.isPrimary) {
      this.soltarHoja(false);
      this.empezarPellizco();
      return;
    }
    this.inicio = { x: evento.clientX, y: evento.clientY, zoom: this.zoom() };
  }

  protected alMover(evento: PointerEvent): void {
    if (this.dedos.has(evento.pointerId)) this.dedos.set(evento.pointerId, this.desdeElCentro(evento));
    if (this.pellizco !== null) {
      this.pellizcar(this.pellizco);
      return;
    }
    if (this.inicio === null || !evento.isPrimary) return;
    const paso = this.enContenido(evento.clientX - this.inicio.x, evento.clientY - this.inicio.y);
    const mesa = this.mesa().nativeElement;
    if (this.arrastre() === null && !this.moviendoZoom()) {
      if (Math.hypot(paso.x, paso.y) < UMBRAL_ARRASTRE) return;
      if (this.inicio.zoom === null && Math.abs(paso.y) > Math.abs(paso.x)) {
        // Hacia abajo es recargar (D-176), no pasar la hoja.
        this.inicio = null;
        return;
      }
      // Desde aquí es un arrastre: ya no es un toque en «Pedir».
      mesa.setPointerCapture?.(evento.pointerId);
      if (this.inicio.zoom !== null) this.moviendoZoom.set(true);
    }
    if (this.inicio.zoom !== null) {
      const { x, y, escala } = this.inicio.zoom;
      this.cambiarZoom({ x: x + paso.x, y: y + paso.y, escala });
      return;
    }
    const adelante = paso.x < 0;
    const hoja = adelante ? this.pliego() : this.pliego() - 1;
    if (adelante ? this.pliego() >= this.ultimo() : hoja < 0) {
      this.arrastre.set(null);
      return;
    }
    const parte = Math.min(1, Math.abs(paso.x) / (mesa.clientWidth * 0.5));
    this.enMovimiento.set(hoja);
    this.arrastre.set({ hoja, avance: adelante ? parte : 1 - parte });
  }

  protected alSoltar(evento: PointerEvent): void {
    this.dedos.delete(evento.pointerId);
    if (this.pellizco !== null) {
      this.terminarPellizco();
      return;
    }
    if (this.inicio === null) return;
    if (this.arrastre() !== null) {
      this.soltarHoja(true);
      return;
    }
    const movio = this.moviendoZoom();
    const inicio = this.inicio;
    this.moviendoZoom.set(false);
    this.inicio = null;
    if (movio || Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) >= UMBRAL_ARRASTRE) return;
    if (evento.target instanceof Element && evento.target.closest('button') !== null) return;
    if (this.zoom() !== null) {
      this.cambiarZoom(null);
      return;
    }
    // El punto que se toca se queda bajo el dedo.
    const punto = this.desdeElCentro(evento);
    this.cambiarZoom({ x: punto.x * (1 - AUMENTO), y: punto.y * (1 - AUMENTO), escala: AUMENTO });
  }

  private empezarPellizco(): void {
    const [uno, dos] = [...this.dedos.values()];
    if (uno === undefined || dos === undefined) return;
    const { x, y, escala } = this.zoom() ?? { x: 0, y: 0, escala: 1 };
    const medio = { x: (uno.x + dos.x) / 2, y: (uno.y + dos.y) / 2 };
    // Desde aquí es un gesto: al levantar los dedos no se toca ningún «Pedir».
    for (const id of this.dedos.keys()) this.mesa().nativeElement.setPointerCapture?.(id);
    this.moviendoZoom.set(true);
    this.pellizco = {
      separacion: Math.max(1, Math.hypot(uno.x - dos.x, uno.y - dos.y)),
      escala,
      ancla: { x: (medio.x - x) / escala, y: (medio.y - y) / escala },
    };
  }

  /** D-182: lo que quedó entre los dedos sigue entre ellos mientras se agranda, se achica o se mueve. */
  private pellizcar(pellizco: Pellizco): void {
    const [uno, dos] = [...this.dedos.values()];
    if (uno === undefined || dos === undefined) return;
    const pedida = (pellizco.escala * Math.hypot(uno.x - dos.x, uno.y - dos.y)) / pellizco.separacion;
    const escala = Math.min(AUMENTO_MAXIMO, Math.max(1, pedida));
    this.cambiarZoom({
      x: (uno.x + dos.x) / 2 - pellizco.ancla.x * escala,
      y: (uno.y + dos.y) / 2 - pellizco.ancla.y * escala,
      escala,
    });
  }

  private terminarPellizco(): void {
    this.pellizco = null;
    this.inicio = null;
    this.moviendoZoom.set(false);
    if ((this.zoom()?.escala ?? 1) < AUMENTO_MINIMO) this.cambiarZoom(null);
  }

  private desdeElCentro(evento: PointerEvent): Punto {
    const caja = this.mesa().nativeElement.getBoundingClientRect();
    return this.enContenido(
      evento.clientX - (caja.left + caja.width / 2),
      evento.clientY - (caja.top + caja.height / 2),
    );
  }

  protected alCancelar(): void {
    this.dedos.clear();
    if (this.pellizco !== null) this.terminarPellizco();
    this.moviendoZoom.set(false);
    this.soltarHoja(false);
  }

  private alCargar(evento: Event): void {
    const imagen = evento.target;
    if (imagen instanceof HTMLImageElement && imagen.classList.contains('lamina__imagen') && imagen.naturalHeight > 0) {
      this.proporcion.set(imagen.naturalWidth / imagen.naturalHeight);
    }
  }

  private soltarHoja(puedePasar: boolean): void {
    const arrastre = this.arrastre();
    this.inicio = null;
    if (arrastre === null) return;
    const adelante = arrastre.hoja === this.pliego();
    const recorrido = adelante ? arrastre.avance : 1 - arrastre.avance;
    this.levantar(arrastre.hoja);
    this.arrastre.set(null);
    if (puedePasar && recorrido >= AVANCE_PARA_PASAR) this.pasar(adelante ? 1 : -1);
  }

  private levantar(hoja: number): void {
    this.enMovimiento.set(hoja);
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => this.enMovimiento.set(null), DURACION_PASO_MS);
  }

  /** De la pantalla al contenido: girado 90°, la derecha del contenido es el abajo de la pantalla. */
  private enContenido(x: number, y: number): Punto {
    return this.girada() ? { x: y, y: -x } : { x, y };
  }

  private cambiarZoom(punto: Zoom | null): void {
    const antes = this.zoom() !== null;
    if (punto === null) {
      this.zoom.set(null);
    } else {
      // Sin salirse de la revista.
      const { clientWidth, clientHeight } = this.mesa().nativeElement;
      const tope = (valor: number, lado: number) => {
        const maximo = (lado * (punto.escala - 1)) / 2;
        return Math.min(maximo, Math.max(-maximo, valor));
      };
      this.zoom.set({ x: tope(punto.x, clientWidth), y: tope(punto.y, clientHeight), escala: punto.escala });
    }
    if (antes !== (punto !== null)) this.acercada.emit(punto !== null);
  }
}
