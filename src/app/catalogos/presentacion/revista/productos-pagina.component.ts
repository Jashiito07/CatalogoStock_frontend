import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { enDolares } from '../../../carrito/presentacion/vista-carrito';
import { BotonColocado, BotonPedir, recorteDe } from '../../dominio/pedir-revista';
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
  readonly botones = input<readonly BotonColocado[]>([]);
  readonly pedir = output<BotonPedir>();

  protected readonly recorteDe = recorteDe;

  protected precioDe(boton: BotonPedir): string {
    return enDolares(boton.opciones[0].precio);
  }

  protected tieneOferta(boton: BotonPedir): boolean {
    return boton.opciones.some((c) => c.precioNormal !== null);
  }
}
