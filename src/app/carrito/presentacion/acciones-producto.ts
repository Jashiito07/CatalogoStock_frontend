import { inject, Injectable, signal } from '@angular/core';
import { MessageService } from 'primeng/api';

import { ErrorProductoNoDisponible } from '../aplicacion/gestion-carrito';
import { CANTIDAD_MAXIMA } from '../dominio/carrito';
import { CarritoEnPantalla } from './carrito-en-pantalla';

/**
 * «Agregar al carrito» y «Guardar para después» desde el detalle del producto (RF-CAR-01,
 * RF-CAR-05), con el aviso `p-toast` que pide RNF-12. Funciona sin conexión.
 */
@Injectable({ providedIn: 'root' })
export class AccionesProducto {
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly mensajes = inject(MessageService);

  readonly ocupado = signal(false);

  estaGuardado(productoId: string | null | undefined): boolean {
    return productoId ? this.carrito.estaGuardado(productoId) : false;
  }

  async agregar(productoId: string): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const resultado = await this.carrito.agregar(productoId);
      this.mensajes.add(
        resultado === 'maximo'
          ? {
              severity: 'warn',
              summary: 'Llegaste al máximo',
              detail: `Puedes pedir hasta ${CANTIDAD_MAXIMA} unidades de cada producto.`,
              life: 4000,
            }
          : {
              severity: 'success',
              summary: resultado === 'agregado' ? 'Agregado al carrito' : 'Sumaste una unidad',
              detail: 'Puedes revisarlo en la pestaña Carrito.',
              life: 3000,
            },
      );
    } catch (error) {
      this.avisarError(error, 'No se pudo agregar al carrito');
    } finally {
      this.ocupado.set(false);
    }
  }

  async guardar(productoId: string): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      await this.carrito.guardarParaDespues(productoId);
      this.mensajes.add({
        severity: 'success',
        summary: 'Guardado para después',
        detail: 'Lo encuentras en la pestaña Guardados.',
        life: 3000,
      });
    } catch (error) {
      this.avisarError(error, 'No se pudo guardar');
    } finally {
      this.ocupado.set(false);
    }
  }

  private avisarError(error: unknown, resumen: string): void {
    this.mensajes.add({
      severity: 'error',
      summary: resumen,
      detail:
        error instanceof ErrorProductoNoDisponible
          ? error.message
          : 'No se pudo guardar en el celular. Inténtalo de nuevo.',
      life: 5000,
    });
  }
}
