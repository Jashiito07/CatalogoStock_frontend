import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Badge } from 'primeng/badge';

import { CONTADOR_CARRITO } from '../../compartido.providers';

interface Pestana {
  readonly etiqueta: string;
  readonly icono: string;
  /** Ruta de la pestaña; `null` si la función llega en una fase posterior. */
  readonly ruta: string | null;
}

/**
 * Pestañas de la app del Cliente. Carrito muestra la insignia con las unidades (RNF-12).
 * «Catálogos» lleva a los PDF de campaña (P-033, D-65).
 */
const PESTANAS: readonly Pestana[] = [
  { etiqueta: 'Inicio', icono: 'pi pi-home', ruta: '/inicio' },
  { etiqueta: 'Explorar', icono: 'pi pi-search', ruta: '/catalogo' },
  { etiqueta: 'Catálogos', icono: 'pi pi-file-pdf', ruta: '/catalogos' },
  { etiqueta: 'Carrito', icono: 'pi pi-shopping-cart', ruta: '/carrito' },
  { etiqueta: 'Guardados', icono: 'pi pi-heart', ruta: '/guardados' },
  { etiqueta: 'Cuenta', icono: 'pi pi-user', ruta: '/cuenta' },
];

/**
 * Barra inferior de 6 pestañas. La navegación es de Angular (`routerLink`); Ionic solo
 * aporta el contenedor `ion-footer` de la página. Las pestañas de funciones futuras se ven
 * deshabilitadas y dicen «Próximamente». El área segura inferior queda cubierta.
 */
@Component({
  selector: 'app-barra-pestanas',
  imports: [RouterLink, RouterLinkActive, Badge],
  templateUrl: './barra-pestanas.component.html',
  styleUrl: './barra-pestanas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarraPestanasComponent {
  protected readonly pestanas = PESTANAS;
  protected readonly contadorCarrito = inject(CONTADOR_CARRITO);
}
