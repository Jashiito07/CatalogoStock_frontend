import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonDirective } from 'primeng/button';

import { enDolares } from '../../../carrito/presentacion/vista-carrito';
import { CodigoEncargo, ZonaCodigo } from '../../dominio/codigo-encargo';
import { FotoRecorteComponent } from './foto-recorte.component';

/** Lo que se acaba de agregar desde la revista, para el aviso «¡Agregado con éxito!». */
export interface AgregadoRevista {
  readonly codigo: CodigoEncargo;
  readonly cantidad: number;
  readonly recorte: ZonaCodigo;
}

/**
 * REV2 (RNF-12): aviso al agregar desde la revista, como en la revista digital de la marca: foto,
 * nombre y precio de lo agregado, «Seguir explorando» y «Revisar mi pedido».
 */
@Component({
  selector: 'app-agregado-exito',
  imports: [ButtonDirective, FotoRecorteComponent],
  templateUrl: './agregado-exito.component.html',
  styleUrl: './agregado-exito.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgregadoExitoComponent {
  readonly agregado = input.required<AgregadoRevista>();
  readonly imagenPagina = input<string | null>(null);
  readonly seguir = output<void>();
  readonly revisar = output<void>();

  /** El precio de lo agregado: el de una unidad por la cantidad. */
  protected readonly total = computed(() => {
    const { codigo, cantidad } = this.agregado();
    return enDolares(codigo.precio.multiplicar(cantidad));
  });
}
