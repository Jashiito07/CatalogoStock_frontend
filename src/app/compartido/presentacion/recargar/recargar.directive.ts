import { afterNextRender, Directive, ElementRef, inject, input } from '@angular/core';
import { MessageService } from 'primeng/api';

import { CONECTIVIDAD } from '../../compartido.providers';

/** Lo que baja la página, sin contar la franja de la cámara del celular. */
const ALTO_SENAL = 130;

/** Con internet rápido la señal sería un parpadeo: se ve al menos este tiempo. */
const DURACION_MINIMA_MS = 1000;

interface ElementoRefresco extends HTMLElement {
  pullMin: number;
  pullMax: number;
  pullFactor: number;
  getProgress(): Promise<number>;
}

/** Lo que se usa del evento de `ion-refresher`. */
export interface EventoRecargar {
  readonly target: { complete(): Promise<void> | void };
}

/**
 * D-176: deslizar la pantalla hacia abajo la recarga. Va en `ion-refresher`, que baja toda la página
 * y deja ver `app-senal-recargar` arriba.
 * La acción devuelve `false` si no pudo traer los datos: «Página actualizada» solo sale si es verdad.
 */
@Directive({
  selector: 'ion-refresher[appRecargar]',
  host: { '(ionPull)': 'alDeslizar()', '(ionRefresh)': 'recargar($any($event))' },
})
export class RecargarDirective {
  private readonly mensajes = inject(MessageService);
  private readonly conectividad = inject(CONECTIVIDAD);

  private readonly elemento = inject<ElementRef<ElementoRefresco>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => {
      const franja = parseFloat(getComputedStyle(this.elemento).paddingTop) || 0;
      this.elemento.pullMin = ALTO_SENAL + franja;
      this.elemento.pullMax = ALTO_SENAL + 60 + franja;
      // La página baja un poco más que el dedo, para no tener que deslizar tanto.
      this.elemento.pullFactor = 1.5;
    });
  }

  protected async alDeslizar(): Promise<void> {
    this.ponerAvance(Math.min(1, await this.elemento.getProgress()));
  }

  /** `--recarga` va en `ion-content` porque también curva el borde de la página (styles.scss). */
  private ponerAvance(avance: number): void {
    this.elemento.closest<HTMLElement>('ion-content')?.style.setProperty('--recarga', avance.toFixed(3));
  }

  readonly appRecargar = input.required<() => Promise<boolean>>();

  protected recargar(evento: EventoRecargar): Promise<void> {
    this.ponerAvance(1);
    return this.ejecutar(() => evento.target.complete());
  }

  /** También sirve para un botón «Actualizar», donde el gesto no se puede usar (revista girada, D-177). */
  async ejecutar(alTerminar: () => Promise<void> | void = () => undefined): Promise<void> {
    let actualizada = false;
    let conectado = false;
    try {
      const minimo = new Promise((listo) => setTimeout(listo, DURACION_MINIMA_MS));
      conectado = await this.conectividad.estaConectado();
      actualizada = await this.appRecargar()();
      await minimo;
    } catch {
      // Error del servidor: se queda lo que ya estaba en pantalla y se avisa abajo.
    } finally {
      await alTerminar();
    }
    if (!conectado) {
      this.avisar('warn', 'Sin conexión', 'Conéctate a internet para actualizar. Sigues viendo lo guardado.');
    } else if (!actualizada) {
      this.avisar('error', 'No pudimos actualizar', 'Inténtalo de nuevo en un momento.');
    } else {
      this.avisar('success', 'Página actualizada');
    }
  }

  private avisar(severity: 'success' | 'warn' | 'error', summary: string, detail?: string): void {
    this.mensajes.add({ severity, summary, ...(detail === undefined ? {} : { detail }), life: detail === undefined ? 2000 : 4000 });
  }
}
