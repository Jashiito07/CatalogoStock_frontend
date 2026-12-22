import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { enDolares, textoDescuento } from '../../../carrito/presentacion/vista-carrito';
import { BotonColocado, BotonPedir, fotoPropiaDe, paginaDeFoto, recorteDe } from '../../dominio/pedir-revista';
import { FotoRecorteComponent } from './foto-recorte.component';

/**
 * REV2: debajo de cada página, una tarjeta pequeña por producto (foto recortada de la página,
 * nombre, precio y cuántas opciones tiene), que se desliza de lado. Abre la misma ficha que «Pedir».
 */
@Component({
  selector: 'app-productos-pagina',
  imports: [FotoRecorteComponent],
  templateUrl: './productos-pagina.component.html',
  styleUrl: './productos-pagina.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductosPaginaComponent {
  readonly numero = input.required<number>();
  readonly imagen = input<string | null>(null);
  /** D-169: la imagen de otra página, para la foto que sale de allí (la bolsa de regalo). */
  readonly imagenDe = input<(pagina: number) => string | null>(() => null);
  readonly botones = input<readonly BotonColocado[]>([]);
  readonly pedir = output<BotonPedir>();

  protected readonly recorteDe = recorteDe;
  protected readonly fotoPropiaDe = fotoPropiaDe;

  /** La imagen de donde sale la foto del botón: esta página o, si es otra, la de esa página. */
  protected fotoDe(boton: BotonPedir): string | null {
    const pagina = paginaDeFoto(boton);
    return pagina === this.numero() ? this.imagen() : this.imagenDe()(pagina);
  }

  protected precioDe(boton: BotonPedir): string {
    return enDolares(boton.opciones[0].precio);
  }

  protected descuentoDe(boton: BotonPedir): string | null {
    return textoDescuento(boton.opciones[0].precioNormal, boton.opciones[0].precio);
  }
}
