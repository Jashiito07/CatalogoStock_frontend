import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { ButtonDirective } from 'primeng/button';
import { Drawer } from 'primeng/drawer';
import { Image } from 'primeng/image';

import { EtiquetaEstadoComponent } from '../etiqueta-estado/etiqueta-estado.component';
import { VistaProducto } from '../vistas';

/**
 * Detalle del producto como hoja inferior (`p-drawer` abajo, modal). Se cierra con el botón
 * ✕, con Esc y tocando fuera; PrimeNG administra el foco. Muestra solo datos que el sistema
 * tiene: foto, marca, nombre, precio, disponibilidad y descripción. El carrito llega en una
 * fase posterior: el botón queda deshabilitado con «Próximamente».
 */
@Component({
  selector: 'app-hoja-producto',
  imports: [Drawer, Image, ButtonDirective, EtiquetaEstadoComponent],
  templateUrl: './hoja-producto.component.html',
  styleUrl: './hoja-producto.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HojaProductoComponent {
  readonly producto = input<VistaProducto | null>(null);
  readonly visible = model(false);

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
