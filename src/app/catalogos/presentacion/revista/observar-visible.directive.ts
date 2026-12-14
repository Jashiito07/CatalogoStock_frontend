import { Directive, ElementRef, inject, input, OnDestroy, OnInit, output } from '@angular/core';

/**
 * REV2: avisa cuánto de un elemento se ve en pantalla (0 a 1). La revista lo usa para descargar
 * solo las páginas cercanas y para saber en qué página va el contador. Sin IntersectionObserver
 * (navegadores muy viejos), se da por visible.
 */
@Directive({ selector: '[appObservarVisible]' })
export class ObservarVisibleDirective implements OnInit, OnDestroy {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Margen alrededor de la pantalla: con «100% 0px» avisa una pantalla antes de llegar. */
  readonly margenVisible = input('0px');
  readonly visible = output<number>();
  private observador: IntersectionObserver | null = null;

  ngOnInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.visible.emit(1);
      return;
    }
    this.observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) this.visible.emit(entrada.isIntersecting ? entrada.intersectionRatio : 0);
      },
      { rootMargin: this.margenVisible(), threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    this.observador.observe(this.elemento.nativeElement);
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
  }
}
