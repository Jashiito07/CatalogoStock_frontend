import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Carousel, CarouselContent, CarouselIndicator, CarouselItem } from 'primeng/carousel';

import { enDolares, textoDescuento } from '../../../carrito/presentacion/vista-carrito';
import { EstadoPortada, LaminaPortada } from './estado-portada';

/** Cada cuánto cambia sola la lámina. */
export const INTERVALO_PORTADA_MS = 5000;

/**
 * Portada viva (D-188, DEC-138): la revista llena la parte alta de Inicio y cambia sola, con un
 * botón que abre esa página. Se detiene al tocarla, con el botón de pausa, al salir de Inicio y si
 * el celular pide menos movimiento.
 */
@Component({
  selector: 'app-portada-viva',
  imports: [RouterLink, ButtonDirective, Carousel, CarouselContent, CarouselIndicator, CarouselItem],
  templateUrl: './portada-viva.component.html',
  styleUrl: './portada-viva.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortadaVivaComponent {
  protected readonly portada = inject(EstadoPortada);
  private readonly carrusel = viewChild(Carousel);

  /** `false` mientras Inicio no está a la vista (Ionic conserva la pantalla). */
  readonly activa = input(true);

  protected readonly actual = signal(0);
  protected readonly enPausa = signal(
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  protected readonly vistas = computed(() =>
    this.portada.laminas().map((lamina) => ({
      ...lamina,
      imagen: this.fondo(lamina),
      foco: lamina.oferta ? this.focoDe(lamina.oferta.recorte) : '50% 0%',
      precio: lamina.oferta ? enDolares(lamina.oferta.codigo.precio) : null,
      descuento: lamina.oferta ? textoDescuento(lamina.oferta.codigo.precioNormal, lamina.oferta.codigo.precio) : null,
    })),
  );

  constructor() {
    // Solo se descargan la lámina que se ve y la siguiente.
    effect(() => {
      const laminas = this.portada.laminas();
      if (laminas.length === 0) return;
      for (const i of [this.actual(), this.actual() + 1]) {
        const lamina = laminas[i % laminas.length];
        if (lamina) void this.portada.pedir(lamina.catalogo.id, lamina.pagina);
      }
    });
    let reloj: ReturnType<typeof setTimeout> | null = null;
    const detener = () => {
      if (reloj !== null) clearTimeout(reloj);
      reloj = null;
    };
    effect(() => {
      this.actual(); // al cambiar de lámina (sola o con el dedo) empieza a contar otra vez
      detener();
      if (this.enPausa() || !this.activa() || this.portada.laminas().length < 2) return;
      const avanzar = () => {
        if (!document.hidden) this.carrusel()?.next();
        reloj = setTimeout(avanzar, INTERVALO_PORTADA_MS);
      };
      reloj = setTimeout(avanzar, INTERVALO_PORTADA_MS);
    });
    inject(DestroyRef).onDestroy(detener);
  }

  protected alCambiar(indice: number): void {
    if (indice >= 0) this.actual.set(indice);
  }

  protected alternarPausa(): void {
    this.enPausa.update((p) => !p);
  }

  private fondo(lamina: LaminaPortada): string {
    const url = this.portada.imagen(lamina.catalogo.id, lamina.pagina);
    return url === null ? 'none' : `url("${url}")`;
  }

  /** El producto queda a la vista cuando la página se recorta a los lados o por arriba. */
  private focoDe(r: { x: number; y: number; ancho: number; alto: number }): string {
    return `${Math.round(r.x + r.ancho / 2)}% ${Math.round(r.y + r.alto / 2)}%`;
  }
}
