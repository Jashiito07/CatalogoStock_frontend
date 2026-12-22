import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';

import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { REPOSITORIO_CARRITO } from '../carrito.tokens';
import { estaSilenciado, horasOlvidado, textoDelOlvido } from '../dominio/recordatorio';
import { CarritoEnPantalla } from './carrito-en-pantalla';

/** Recordatorio del carrito olvidado en Inicio y en el chatbot (D-180). Funciona sin conexión. */
@Injectable({ providedIn: 'root' })
export class RecordatorioCarrito {
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly repositorio = inject(REPOSITORIO_CARRITO);
  private readonly gestor = inject(GestorSesion);

  private readonly horas = signal<number | null>(null);
  private readonly silenciado = signal(true);

  /** El recordatorio para el chatbot; `null` si no hay un carrito olvidado. */
  readonly texto = computed(() => {
    const horas = this.horas();
    const unidades = this.carrito.contador();
    return horas === null || unidades === 0 ? null : textoDelOlvido(unidades, horas);
  });
  /** El de Inicio: respeta «Ahora no». */
  readonly textoEnInicio = computed(() => (this.silenciado() ? null : this.texto()));

  private consulta = 0;

  constructor() {
    // Cada cambio del carrito reinicia la cuenta.
    effect(() => {
      this.carrito.lineas();
      this.carrito.encargos();
      void this.revisar();
    });
    // La app puede pasar días abierta en segundo plano: se revisa al volver.
    const documento = inject(DOCUMENT);
    const alVolver = () => {
      if (documento.visibilityState === 'visible') void this.revisar();
    };
    documento.addEventListener('visibilitychange', alVolver);
    inject(DestroyRef).onDestroy(() => documento.removeEventListener('visibilitychange', alVolver));
  }

  async revisar(): Promise<void> {
    const consulta = ++this.consulta;
    const usuarioId = this.gestor.actual()?.usuario.id ?? null;
    const unidades = this.carrito.contador();
    let horas: number | null = null;
    let silenciado = true;
    if (usuarioId !== null && unidades > 0) {
      try {
        const [ultimoCambio, silenciadoEn] = await Promise.all([
          this.repositorio.ultimoCambio(usuarioId),
          this.repositorio.recordatorioSilenciadoEn(usuarioId),
        ]);
        const ahora = new Date();
        horas = horasOlvidado(unidades, ultimoCambio, ahora);
        silenciado = estaSilenciado(silenciadoEn, ahora);
      } catch {
        // Es solo una ayuda: si no se puede leer, no se muestra.
      }
    }
    if (consulta !== this.consulta) return;
    this.horas.set(horas);
    this.silenciado.set(silenciado);
  }

  /** «Ahora no»: se oculta al instante y vuelve a aparecer después de un día. */
  async silenciar(): Promise<void> {
    this.consulta++;
    this.silenciado.set(true);
    const usuarioId = this.gestor.actual()?.usuario.id;
    if (usuarioId === undefined) return;
    try {
      await this.repositorio.silenciarRecordatorio(usuarioId, new Date().toISOString());
    } catch {
      // Queda oculto hasta la próxima revisión.
    }
  }
}
