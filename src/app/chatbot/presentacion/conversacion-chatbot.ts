import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import { RecordatorioCarrito } from '../../carrito/presentacion/recordatorio-carrito';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { ResponderPregunta } from '../aplicacion/responder-pregunta.caso-uso';
import { Ficha } from '../dominio/ficha';
import { LARGO_MAXIMO_PREGUNTA } from '../dominio/pregunta';
import { Respuesta } from '../dominio/respuesta';

export interface Turno {
  readonly id: number;
  readonly pregunta: string;
  /** `null` mientras se busca. */
  readonly respuesta: Respuesta | null;
}

const SUGERENCIAS = [
  '¿Para qué sirve la app?',
  '¿Qué hay en stock?',
  '¿Qué marcas tienes?',
  'Perfumes hasta $50',
  '¿Cómo hago un pedido?',
  '¿Qué puedes hacer?',
];
/** Con un carrito olvidado: lo que suele detener una compra (D-180). */
const SUGERENCIAS_DE_CARRITO = [
  '¿Cómo hago mi pedido?',
  '¿Cómo pago?',
  '¿Cómo me lo entregan?',
  'Lo estoy pensando',
  'Quiero hablar con mi vendedor',
];
const SUGERENCIAS_DE_PRODUCTO = [
  '¿Cuánto cuesta?',
  '¿Está disponible?',
  '¿Qué características tiene?',
  '¿De qué marca es?',
];

/**
 * Conversación del chatbot (F10). Vive solo en memoria: no se guarda ni se envía a ningún servidor, y
 * se borra al cambiar de cuenta.
 */
@Injectable()
export class ConversacionChatbot {
  private readonly responder = inject(ResponderPregunta);
  private readonly indice = inject(IndiceEncargo);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly gestor = inject(GestorSesion);

  private readonly recordatorio = inject(RecordatorioCarrito);

  readonly turnos = signal<readonly Turno[]>([]);
  /** Producto elegido con «Preguntar por este producto» (RF-ASI-01). */
  readonly producto = signal<Ficha | null>(null);
  readonly ocupado = computed(() => this.turnos().some((t) => t.respuesta === null));
  /** Carrito olvidado, para preguntar si todo va bien (D-180). */
  readonly olvido = computed(() => (this.producto() === null ? this.recordatorio.texto() : null));
  readonly sugerencias = computed(() => {
    if (this.producto() !== null) return SUGERENCIAS_DE_PRODUCTO;
    return this.olvido() === null ? SUGERENCIAS : SUGERENCIAS_DE_CARRITO;
  });

  private siguienteId = 1;
  private usuarioId = this.gestor.actual()?.usuario.id ?? null;
  private indiceActualizado = false;
  /** Elección en curso: una pregunta rápida espera a que el producto esté cargado. */
  private eleccion: Promise<unknown> = Promise.resolve();
  private ultimoElegido: string | null = null;

  constructor() {
    const dejarDeOir = this.gestor.suscribir((sesion) => {
      const usuarioId = sesion?.usuario.id ?? null;
      if (usuarioId === this.usuarioId) return;
      this.usuarioId = usuarioId;
      this.turnos.set([]);
      this.producto.set(null);
    });
    inject(DestroyRef).onDestroy(dejarDeOir);
  }

  /** Una vez por sesión de la app, con conexión, trae los códigos nuevos sin hacer esperar. */
  async actualizarDatos(): Promise<void> {
    if (this.indiceActualizado || !(await this.conectividad.estaConectado())) return;
    this.indiceActualizado = true;
    try {
      await this.indice.actualizar();
    } catch {
      this.indiceActualizado = false;
    }
  }

  /** Devuelve `false` si el producto ya no está guardado como disponible. */
  elegirProducto(id: string | null): Promise<boolean> {
    this.ultimoElegido = id;
    const eleccion = this.cargarProducto(id);
    this.eleccion = eleccion;
    return eleccion;
  }

  private async cargarProducto(id: string | null): Promise<boolean> {
    const ficha = id === null ? null : await this.responder.producto(id);
    if (this.ultimoElegido === id) this.producto.set(ficha);
    return id === null || ficha !== null;
  }

  /** D-182: vacía la conversación y devuelve lo que había, por si se deshace. */
  limpiar(): readonly Turno[] {
    const antes = this.turnos();
    this.turnos.set([]);
    return antes;
  }

  /** Vuelve a poner lo que se limpió, antes de lo que se haya preguntado después. */
  restaurar(antes: readonly Turno[]): void {
    this.turnos.update((turnos) => [...antes, ...turnos]);
  }

  async preguntar(texto: string): Promise<void> {
    const pregunta = texto.trim().slice(0, LARGO_MAXIMO_PREGUNTA);
    if (pregunta === '' || this.ocupado()) return;
    const usuarioId = this.usuarioId;
    const id = this.siguienteId++;
    const anterior = this.turnos().at(-1)?.respuesta?.sobre ?? null;
    this.turnos.update((turnos) => [...turnos, { id, pregunta, respuesta: null }]);
    await this.eleccion;
    const respuesta = await this.responder.ejecutar(pregunta, {
      producto: this.producto(),
      anterior,
      nombre: this.gestor.actual()?.usuario.nombre ?? null,
    });
    if (usuarioId !== this.usuarioId) return;
    this.turnos.update((turnos) => turnos.map((t) => (t.id === id ? { ...t, respuesta } : t)));
  }
}
