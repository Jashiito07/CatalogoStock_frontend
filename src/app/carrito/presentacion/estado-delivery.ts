import { inject, Injectable, signal } from '@angular/core';

import { CLAVES_METADATOS } from '../../compartido/aplicacion/claves-metadatos';
import { BASE_DATOS_LOCAL } from '../../compartido/compartido.providers';
import { Delivery, DELIVERY_INICIAL } from '../../pedidos/dominio/entrega';
import { API_TIENDA } from '../../usuarios/usuarios.providers';

/**
 * D-195: lo que cuesta el delivery y en qué ciudad se hace. Se guarda el último conocido para mostrar
 * el total también sin conexión; el definitivo lo pone el servidor al recibir el pedido (RN-07).
 */
@Injectable({ providedIn: 'root' })
export class EstadoDelivery {
  private readonly tienda = inject(API_TIENDA);
  private readonly baseDatos = inject(BASE_DATOS_LOCAL);

  readonly delivery = signal<Delivery>(DELIVERY_INICIAL);

  async cargar(): Promise<void> {
    try {
      const actual = await this.tienda.delivery();
      if (actual === null) return;
      this.delivery.set(actual);
      await this.baseDatos.ejecutar('INSERT OR REPLACE INTO metadatos (clave, valor) VALUES (?, ?)', [
        CLAVES_METADATOS.delivery,
        JSON.stringify(actual),
      ]);
    } catch {
      await this.usarGuardado().catch(() => undefined);
    }
  }

  private async usarGuardado(): Promise<void> {
    const [fila] = await this.baseDatos.consultar<{ valor: string }>('SELECT valor FROM metadatos WHERE clave = ?', [
      CLAVES_METADATOS.delivery,
    ]);
    if (fila !== undefined) this.delivery.set(JSON.parse(fila.valor) as Delivery);
  }
}
