import { ChangeDetectionStrategy, Component, input, model, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { Image } from 'primeng/image';

import { EtiquetaEstadoComponent } from '../etiqueta-estado/etiqueta-estado.component';
import { VistaProducto } from '../vistas';

/**
 * Detalle del producto como hoja inferior (`p-drawer` abajo, modal). Se cierra con el botón
 * ✕, con Esc y tocando fuera; PrimeNG administra el foco. Muestra solo datos que el sistema
 * tiene: foto, marca, nombre, precio, disponibilidad y descripción. «Agregar al carrito» y
 * «Guardar para después» (F5, RF-CAR-01, RF-CAR-05) avisan a la página, que los ejecuta.
 */
@Component({
  selector: 'app-hoja-producto',
  imports: [RouterLink, Drawer, Image, ButtonDirective, EtiquetaEstadoComponent],
  templateUrl: './hoja-producto.component.html',
  styleUrl: './hoja-producto.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HojaProductoComponent {
  readonly producto = input<VistaProducto | null>(null);
  readonly visible = model(false);
  /** `true` si el producto ya está en guardados (el botón lo indica). */
  readonly guardado = input(false);
  /** Mientras se guarda en el celular (evita el doble toque). */
  readonly ocupado = input(false);
  readonly agregar = output<string>();
  readonly guardar = output<string>();

  /** URLs que no cargaron (por ejemplo, la foto grande sin conexión). */
  private readonly fallidas = signal<ReadonlySet<string>>(new Set());

  protected imagenVisible(): string | null {
    const producto = this.producto();
    // Primero la foto de detalle; si falla, la miniatura (D-80).
    const candidatas = [producto?.imagenDetalleUrl ?? null, producto?.imagenUrl ?? null];
    return candidatas.find((url): url is string => url !== null && !this.fallidas().has(url)) ?? null;
  }

  protected alFallarImagen(): void {
    const actual = this.imagenVisible();
    if (actual !== null) this.fallidas.update((anteriores) => new Set([...anteriores, actual]));
  }
}
