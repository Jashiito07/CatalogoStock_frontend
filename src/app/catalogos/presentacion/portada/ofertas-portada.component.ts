import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { enDolares, textoDescuento } from '../../../carrito/presentacion/vista-carrito';
import { FotoRecorteComponent } from '../revista/foto-recorte.component';
import { EstadoPortada } from './estado-portada';

/**
 * «Ofertas de la campaña» en Inicio (D-188): el toque abre la revista en la página del producto,
 * donde se pide. Cada foto se descarga solo cuando su tarjeta aparece.
 */
@Component({
  selector: 'app-ofertas-portada',
  imports: [RouterLink, FotoRecorteComponent],
  templateUrl: './ofertas-portada.component.html',
  styleUrl: './ofertas-portada.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfertasPortadaComponent {
  private readonly portada = inject(EstadoPortada);
  private readonly tarjetas = viewChildren<ElementRef<HTMLElement>>('tarjeta');

  protected readonly vistas = computed(() =>
    this.portada.ofertas().map((oferta) => ({
      oferta,
      imagen: this.portada.imagen(oferta.catalogoId, oferta.paginaFoto),
      precio: enDolares(oferta.codigo.precio),
      precioNormal: oferta.codigo.precioNormal === null ? null : enDolares(oferta.codigo.precioNormal),
      descuento: textoDescuento(oferta.codigo.precioNormal, oferta.codigo.precio),
    })),
  );

  constructor() {
    let observador: IntersectionObserver | null = null;
    afterRenderEffect(() => {
      const tarjetas = this.tarjetas();
      const ofertas = this.portada.ofertas();
      observador?.disconnect();
      const pedir = (elemento: Element) => {
        const oferta = ofertas[tarjetas.findIndex((t) => t.nativeElement === elemento)];
        if (oferta) void this.portada.pedir(oferta.catalogoId, oferta.paginaFoto);
      };
      observador = new IntersectionObserver((entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          pedir(e.target);
          observador?.unobserve(e.target);
        }
      });
      for (const t of tarjetas) observador.observe(t.nativeElement);
    });
    inject(DestroyRef).onDestroy(() => observador?.disconnect());
  }
}
