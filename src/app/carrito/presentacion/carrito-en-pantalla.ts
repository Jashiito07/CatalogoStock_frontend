import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import { Dinero } from '../../compartido/dominio/dinero';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { CodigoEncargo } from '../../catalogos/dominio/codigo-encargo';
import { GestionCarrito, ResultadoAgregar } from '../aplicacion/gestion-carrito';
import { GestionEncargos, ResultadoEncargo } from '../aplicacion/gestion-encargos';
import { ItemCarrito, ItemGuardado, Linea } from '../dominio/carrito';
import { LineaEncargo, resumirDosSecciones } from '../dominio/encargo';

/**
 * Estado del carrito y de guardados para las pantallas (F5). Lee y escribe en SQLite; el
 * contador del carrito (RNF-12) se actualiza al instante. Cambia de cuenta con la sesión (D-89).
 */
@Injectable({ providedIn: 'root' })
export class CarritoEnPantalla {
  private readonly gestion = inject(GestionCarrito);
  private readonly encargosGestion = inject(GestionEncargos);
  private readonly gestor = inject(GestorSesion);

  readonly lineas = signal<readonly Linea<ItemCarrito>[]>([]);
  readonly guardados = signal<readonly Linea<ItemGuardado>[]>([]);
  /** F5b / D-95: sección «Por encargo». */
  readonly encargos = signal<readonly LineaEncargo[]>([]);
  readonly cargando = signal(false);
  /** Ya se leyó el carrito de la cuenta actual al menos una vez (evita mostrar «vacío» mientras carga). */
  readonly listo = signal(false);
  readonly error = signal<string | null>(null);

  /** D-95: las dos secciones y su total. */
  readonly secciones = computed(() => resumirDosSecciones(this.lineas(), this.encargos()));
  /** Sección «Entrega inmediata». */
  readonly resumen = computed(() => this.secciones().inmediata);
  /** Unidades disponibles de las dos secciones: el número de la insignia (RNF-12). */
  readonly contador = computed(() => this.secciones().unidades);
  readonly subtotal = computed<Dinero>(() => this.resumen().subtotal);
  readonly total = computed<Dinero>(() => this.secciones().total);

  private usuarioCargado: string | null = null;

  constructor() {
    const dejarDeOir = this.gestor.suscribir((sesion) => {
      const usuarioId = sesion?.usuario.id ?? null;
      if (usuarioId !== this.usuarioCargado) void this.recargar();
    });
    inject(DestroyRef).onDestroy(dejarDeOir);
    void this.recargar();
  }

  private usuarioId(): string | null {
    return this.gestor.actual()?.usuario.id ?? null;
  }

  private lecturaEnCurso: Promise<void> | null = null;
  private repetirLectura = false;

  /**
   * Vuelve a leer el carrito y los guardados de la cuenta actual. Al abrir la app se pide varias
   * veces seguidas (sesión, pantalla, catálogo): las llamadas se juntan en una sola lectura y, si
   * llega otra mientras lee, se lee una vez más al terminar. Así el resultado (y el aviso de error)
   * es el de la última lectura.
   */
  recargar(): Promise<void> {
    if (this.lecturaEnCurso) {
      this.repetirLectura = true;
      return this.lecturaEnCurso;
    }
    this.lecturaEnCurso = (async () => {
      do {
        this.repetirLectura = false;
        await this.leer();
      } while (this.repetirLectura);
    })().finally(() => {
      this.lecturaEnCurso = null;
    });
    return this.lecturaEnCurso;
  }

  private async leer(): Promise<void> {
    const usuarioId = this.usuarioId();
    this.usuarioCargado = usuarioId;
    if (usuarioId === null) {
      this.lineas.set([]);
      this.guardados.set([]);
      this.encargos.set([]);
      this.listo.set(false);
      return;
    }
    this.cargando.set(true);
    try {
      // Un reintento: en el navegador la base local puede tardar en abrir la primera vez.
      const [carrito, guardados, encargos] = await this.leerCuenta(usuarioId).catch(() =>
        this.leerCuenta(usuarioId),
      );
      if (this.usuarioId() !== usuarioId) return;
      this.lineas.set(carrito.lineas);
      this.guardados.set(guardados);
      this.encargos.set(encargos);
      this.error.set(null);
    } catch {
      this.error.set('No se pudo leer tu carrito guardado en el celular. Inténtalo de nuevo.');
    } finally {
      this.cargando.set(false);
      if (this.usuarioId() === usuarioId) this.listo.set(true);
    }
  }

  private leerCuenta(usuarioId: string) {
    return Promise.all([
      this.gestion.cargarCarrito(usuarioId),
      this.gestion.cargarGuardados(usuarioId),
      this.encargosGestion.cargar(usuarioId),
    ]);
  }

  agregar(productoId: string): Promise<ResultadoAgregar> {
    return this.conCuenta((id) => this.gestion.agregar(id, productoId));
  }

  cambiarCantidad(productoId: string, cantidad: number): Promise<void> {
    return this.conCuenta((id) => this.gestion.cambiarCantidad(id, productoId, cantidad));
  }

  eliminar(productoId: string): Promise<void> {
    return this.conCuenta((id) => this.gestion.eliminar(id, productoId));
  }

  guardarParaDespues(productoId: string): Promise<void> {
    return this.conCuenta((id) => this.gestion.guardarParaDespues(id, productoId));
  }

  moverAGuardados(productoId: string): Promise<void> {
    return this.conCuenta((id) => this.gestion.moverAGuardados(id, productoId));
  }

  moverAlCarrito(productoId: string): Promise<void> {
    return this.conCuenta((id) => this.gestion.moverAlCarrito(id, productoId));
  }

  quitarGuardado(productoId: string): Promise<void> {
    return this.conCuenta((id) => this.gestion.quitarGuardado(id, productoId));
  }

  /** F5b: agrega un código por encargo (o los dos de un SET de combinación, D-111). */
  agregarEncargo(
    codigo: CodigoEncargo,
    otraParte: CodigoEncargo | null = null,
    cantidad = 1,
  ): Promise<ResultadoEncargo> {
    return this.conCuenta((id) => this.encargosGestion.agregar(id, codigo, otraParte, cantidad));
  }

  cambiarCantidadEncargo(clave: string, cantidad: number): Promise<void> {
    return this.conCuenta((id) => this.encargosGestion.cambiarCantidad(id, clave, cantidad));
  }

  eliminarEncargo(clave: string): Promise<void> {
    return this.conCuenta((id) => this.encargosGestion.eliminar(id, clave));
  }

  estaGuardado(productoId: string): boolean {
    return this.guardados().some((l) => l.item.productoId === productoId);
  }

  private async conCuenta<T>(accion: (usuarioId: string) => Promise<T>): Promise<T> {
    const usuarioId = this.usuarioId();
    if (usuarioId === null) throw new Error('No hay una sesión iniciada.');
    try {
      return await accion(usuarioId);
    } finally {
      await this.recargar();
    }
  }
}
