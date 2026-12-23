import { DestroyRef, inject, Injectable, signal } from '@angular/core';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { CarritoEnPantalla } from '../../carrito/presentacion/carrito-en-pantalla';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { GestionPedidos, ResultadoSincronizacion } from '../aplicacion/gestion-pedidos';
import { Dinero } from '../../compartido/dominio/dinero';
import { EntregaElegida } from '../dominio/entrega';
import { Destinatario, PedidoApp } from '../dominio/pedido';

/**
 * Pedidos del Cliente para las pantallas (F6). Lee de SQLite y sincroniza solo: al iniciar la
 * sesión, al volver la conexión (CA-17) y al crear o cancelar un pedido.
 */
@Injectable({ providedIn: 'root' })
export class PedidosEnPantalla {
  private readonly gestion = inject(GestionPedidos);
  private readonly gestor = inject(GestorSesion);
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly conectividad = inject(CONECTIVIDAD);

  readonly pedidos = signal<readonly PedidoApp[]>([]);
  readonly cargando = signal(false);
  readonly sincronizando = signal(false);
  readonly error = signal<string | null>(null);
  /**
   * D-147: líneas sin stock en las que el Cliente eligió esperar (ids del servidor). Vale mientras
   * la app está abierta; pagar el pedido ya confirma que espera.
   */
  readonly esperando = signal<ReadonlySet<string>>(new Set());

  constructor() {
    const destruir = inject(DestroyRef);
    const dejarSesion = this.gestor.suscribir(() => void this.sincronizar());
    destruir.onDestroy(dejarSesion);
    void this.conectividad
      .alCambiar((conectado) => {
        if (conectado) void this.sincronizar();
      })
      .then((dejar) => destruir.onDestroy(dejar))
      .catch(() => undefined);
    void this.sincronizar();
  }

  private usuarioId(): string | null {
    return this.gestor.actual()?.usuario.id ?? null;
  }

  async recargar(): Promise<void> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) {
      this.pedidos.set([]);
      return;
    }
    this.cargando.set(true);
    try {
      this.pedidos.set(await this.gestion.listar(usuarioId));
      this.error.set(null);
    } catch {
      this.error.set('No se pudieron leer tus pedidos guardados en el celular.');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Envía la cola y trae el estado oficial; nunca lanza (sin conexión, espera a la próxima). */
  async sincronizar(): Promise<ResultadoSincronizacion | null> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) {
      this.pedidos.set([]);
      return null;
    }
    this.sincronizando.set(true);
    try {
      return await this.gestion.sincronizar(usuarioId);
    } catch {
      return null;
    } finally {
      this.sincronizando.set(false);
      await this.recargar();
    }
  }

  buscar(clave: string): Promise<PedidoApp | null> {
    const usuarioId = this.usuarioId();
    return usuarioId === null ? Promise.resolve(null) : this.gestion.buscar(usuarioId, clave);
  }

  /** RF-PED-01: crea el pedido (también sin conexión) e intenta enviarlo enseguida. */
  async crear(
    nota: string,
    usarPremio = false,
    destinatario: Destinatario | null = null,
    entrega: { readonly elegida: EntregaElegida; readonly costo: Dinero } | null = null,
  ): Promise<PedidoApp> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) throw new Error('No hay una sesión iniciada.');
    const pedido = await this.gestion.crearDesdeCarrito(usuarioId, nota, usarPremio, destinatario, entrega);
    await this.carrito.recargar();
    await this.recargar();
    void this.sincronizar();
    return pedido;
  }

  esperar(idLinea: string): void {
    this.esperando.update((ids) => new Set([...ids, idLinea]));
  }

  /** D-147: quita del pedido una línea sin stock; el total baja (lo recalcula el servidor). */
  async quitarLinea(clave: string, idLinea: string): Promise<PedidoApp> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) throw new Error('No hay una sesión iniciada.');
    try {
      return await this.gestion.quitarLinea(usuarioId, clave, idLinea);
    } finally {
      await this.recargar();
    }
  }

  /** APP-02: el pedido rechazado vuelve al carrito; devuelve los nombres de lo que ya no está. */
  async devolverAlCarrito(clave: string): Promise<readonly string[]> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) throw new Error('No hay una sesión iniciada.');
    try {
      return await this.gestion.devolverAlCarrito(usuarioId, clave);
    } finally {
      await this.carrito.recargar();
      await this.recargar();
    }
  }

  async cancelar(clave: string, motivo: string): Promise<PedidoApp | null> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) throw new Error('No hay una sesión iniciada.');
    try {
      return await this.gestion.cancelar(usuarioId, clave, motivo);
    } finally {
      await this.recargar();
    }
  }
}
