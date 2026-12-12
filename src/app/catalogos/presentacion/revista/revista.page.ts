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
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { Badge } from 'primeng/badge';
import { ButtonDirective } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { map } from 'rxjs';

import { CarritoEnPantalla } from '../../../carrito/presentacion/carrito-en-pantalla';
import { BotonPedir } from '../../dominio/pedir-revista';

import {
  limitarPagina,
  limitarZoom,
  paginaAnterior,
  paginaSiguiente,
  pliego,
  textoContador,
  ZOOM_MAXIMO,
  ZOOM_MINIMO,
} from '../../dominio/revista';
import { EstadoRevista } from './estado-revista';
import { LaminaRevistaComponent } from './lamina-revista.component';
import { TarjetaPedirComponent } from './tarjeta-pedir.component';

/** Ancho desde el que se ven dos páginas juntas, como una revista abierta. */
export const CONSULTA_DOBLE_PAGINA = '(min-width: 900px)';
/** Distancia mínima del deslizamiento (px) para cambiar de página. */
const DESLIZAMIENTO_MINIMO = 50;
const PASO_ZOOM = 0.5;

interface Puntero {
  readonly x: number;
  readonly y: number;
}

/**
 * Revista interactiva del Cliente (D-119, parte C): las páginas del catálogo como imágenes, con
 * deslizar para pasar, pellizcar o los botones para el zoom, contador, miniaturas, «Ir a página» y
 * búsqueda por código. Arriba dice «Catálogos de <Mi negocio>». Parte D: un botón «Pedir» sobre
 * cada producto abre su tarjeta y lo agrega a «Mi pedido» por encargo. Necesita conexión (la
 * revista sin conexión llega en la parte E).
 */
@Component({
  selector: 'app-revista',
  imports: [
    IonContent,
    FormsModule,
    RouterLink,
    Badge,
    ButtonDirective,
    Drawer,
    InputText,
    Message,
    Skeleton,
    LaminaRevistaComponent,
    TarjetaPedirComponent,
  ],
  templateUrl: './revista.page.html',
  styleUrl: './revista.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EstadoRevista],
  host: { '(document:keydown)': 'alTeclear($event)' },
})
export class RevistaPage implements OnInit {
  protected readonly estado = inject(EstadoRevista);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly carrito = inject(CarritoEnPantalla);

  protected readonly id = toSignal(this.ruta.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });

  protected readonly pagina = signal(1);
  protected readonly zoom = signal(ZOOM_MINIMO);
  protected readonly doble = signal(false);
  protected readonly verPaginas = signal(false);
  protected irA = '';
  protected codigo = '';
  protected readonly buscandoCodigo = signal(false);
  /** El producto cuya tarjeta está abierta. */
  protected readonly tarjeta = signal<BotonPedir | null>(null);
  protected readonly contadorCarrito = this.carrito.contador;

  protected readonly actuales = computed(() =>
    pliego(this.pagina(), this.estado.total(), this.doble()),
  );
  protected readonly contador = computed(() => textoContador(this.actuales(), this.estado.total()));
  protected readonly hayAnterior = computed(
    () => paginaAnterior(this.pagina(), this.estado.total(), this.doble()) !== null,
  );
  protected readonly haySiguiente = computed(
    () => paginaSiguiente(this.pagina(), this.estado.total(), this.doble()) !== null,
  );
  protected readonly ampliada = computed(() => this.zoom() > ZOOM_MINIMO);
  protected readonly zoomMinimo = ZOOM_MINIMO;
  protected readonly zoomMaximo = ZOOM_MAXIMO;

  private readonly punteros = new Map<number, Puntero>();
  private inicio: Puntero | null = null;
  private distanciaInicial = 0;
  private zoomInicial = ZOOM_MINIMO;

  constructor() {
    // Descarga las páginas que se ven y adelanta las del pliego siguiente.
    effect(() => {
      if (this.estado.carga() !== 'lista') return;
      const total = this.estado.total();
      const visibles = this.actuales();
      const siguiente = paginaSiguiente(this.pagina(), total, this.doble());
      const adelantadas = siguiente === null ? [] : pliego(siguiente, total, this.doble());
      // Solo depende de la página que se ve: las descargas no vuelven a disparar el efecto.
      untracked(() => {
        for (const n of [...visibles, ...adelantadas]) void this.estado.pedir(n, 'grande');
      });
    });
    // Recuerda la página en la dirección, para volver a ella (y para saltar desde otra pantalla).
    effect(() => {
      if (this.estado.carga() !== 'lista') return;
      const pagina = this.actuales()[0];
      void this.router.navigate([], {
        relativeTo: this.ruta,
        queryParams: { pagina },
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    const consulta = globalThis.matchMedia?.(CONSULTA_DOBLE_PAGINA);
    if (consulta) {
      this.doble.set(consulta.matches);
      const alCambiar = (e: MediaQueryListEvent) => this.doble.set(e.matches);
      consulta.addEventListener('change', alCambiar);
      this.destroyRef.onDestroy(() => consulta.removeEventListener('change', alCambiar));
    }
    const inicial = Number(this.ruta.snapshot.queryParamMap.get('pagina') ?? 1);
    void this.estado.cargar(this.id()).then(() => {
      this.pagina.set(limitarPagina(inicial, this.estado.total()));
    });
  }

  protected recargar(): void {
    void this.estado.cargar(this.id());
  }

  protected anterior(): void {
    const destino = paginaAnterior(this.pagina(), this.estado.total(), this.doble());
    if (destino !== null) this.cambiarA(destino);
  }

  protected siguiente(): void {
    const destino = paginaSiguiente(this.pagina(), this.estado.total(), this.doble());
    if (destino !== null) this.cambiarA(destino);
  }

  protected cambiarA(numero: number): void {
    this.pagina.set(limitarPagina(numero, this.estado.total()));
    this.zoom.set(ZOOM_MINIMO);
  }

  protected acercar(): void {
    this.zoom.update((z) => limitarZoom(z + PASO_ZOOM));
  }

  protected alejar(): void {
    this.zoom.update((z) => limitarZoom(z - PASO_ZOOM));
  }

  protected abrirPaginas(): void {
    this.verPaginas.set(true);
    void this.estado.pedirMiniaturas(this.pagina());
  }

  protected elegirMiniatura(numero: number): void {
    this.cambiarA(numero);
    this.verPaginas.set(false);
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

  protected abrirTarjeta(boton: BotonPedir): void {
    this.tarjeta.set(boton);
  }

  protected cerrarTarjeta(): void {
    this.tarjeta.set(null);
  }

  protected alTeclear(evento: KeyboardEvent): void {
    if (this.verPaginas() || this.tarjeta() !== null || this.estado.carga() !== 'lista') return;
    if (evento.target instanceof HTMLInputElement) return;
    if (evento.key === 'ArrowRight') this.siguiente();
    else if (evento.key === 'ArrowLeft') this.anterior();
  }

  // Gestos: un dedo desliza para pasar la página; dos dedos pellizcan para el zoom.

  protected alTocar(evento: PointerEvent): void {
    this.punteros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (this.punteros.size === 1) {
      this.inicio = { x: evento.clientX, y: evento.clientY };
    } else if (this.punteros.size === 2) {
      this.inicio = null;
      this.distanciaInicial = this.distancia();
      this.zoomInicial = this.zoom();
    }
  }

  protected alMover(evento: PointerEvent): void {
    if (!this.punteros.has(evento.pointerId)) return;
    this.punteros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (this.punteros.size === 2 && this.distanciaInicial > 0) {
      this.zoom.set(limitarZoom((this.zoomInicial * this.distancia()) / this.distanciaInicial));
    }
  }

  protected alSoltar(evento: PointerEvent): void {
    const inicio = this.inicio;
    this.punteros.delete(evento.pointerId);
    if (this.punteros.size === 0) this.inicio = null;
    if (!inicio || this.ampliada()) return;
    const dx = evento.clientX - inicio.x;
    const dy = evento.clientY - inicio.y;
    if (Math.abs(dx) < DESLIZAMIENTO_MINIMO || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) this.siguiente();
    else this.anterior();
  }

  protected alCancelar(evento: PointerEvent): void {
    this.punteros.delete(evento.pointerId);
    if (this.punteros.size === 0) this.inicio = null;
  }

  /** Doble toque: amplía al doble o vuelve al tamaño normal. */
  protected alDobleToque(): void {
    this.zoom.set(this.ampliada() ? ZOOM_MINIMO : 2);
  }

  private distancia(): number {
    const [a, b] = [...this.punteros.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
