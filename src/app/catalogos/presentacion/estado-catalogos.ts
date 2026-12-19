import { computed, inject, Injectable, signal } from '@angular/core';

import { TipoConexion } from '../../compartido/aplicacion/puertos/conectividad.puerto';
import {
  FalloLista,
  GestionCatalogos,
} from '../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { ElementoCatalogo } from '../dominio/catalogo';

export type CargaCatalogos = 'cargando' | 'listo';

/**
 * Estado de la pantalla «Catálogos» con signals (P-033, D-65): la lista combinada, de dónde
 * salió (servidor o teléfono) y el avance de cada descarga. Se crea con la página.
 */
@Injectable()
export class EstadoCatalogos {
  private readonly gestion = inject(GestionCatalogos);

  private readonly cargaActual = signal<CargaCatalogos>('cargando');
  private readonly lista = signal<readonly ElementoCatalogo[]>([]);
  private readonly origenActual = signal<'servidor' | 'dispositivo'>('servidor');
  private readonly falloActual = signal<FalloLista | null>(null);
  /** Descargas en curso: id → fracción (0 a 1) o `null` si no se conoce el total. */
  private readonly avances = signal<ReadonlyMap<string, number | null>>(new Map());

  readonly carga = this.cargaActual.asReadonly();
  readonly elementos = this.lista.asReadonly();
  readonly origen = this.origenActual.asReadonly();
  readonly fallo = this.falloActual.asReadonly();
  readonly progreso = this.avances.asReadonly();

  /** La lista es solo la del teléfono (sin conexión o el servidor falló). */
  readonly soloDescargados = computed(() => this.origenActual() === 'dispositivo');

  get guardaEnDispositivo(): boolean {
    return this.gestion.guardaEnDispositivo;
  }

  /** Descarta respuestas de cargas anteriores. */
  private secuencia = 0;

  async cargar(): Promise<void> {
    const consulta = ++this.secuencia;
    this.cargaActual.set('cargando');
    const resultado = await this.gestion.listar();
    if (consulta !== this.secuencia) return;
    this.lista.set(resultado.elementos);
    this.origenActual.set(resultado.origen);
    this.falloActual.set(resultado.fallo);
    this.cargaActual.set('listo');
  }

  descargando(id: string): boolean {
    return this.avances().has(id);
  }

  /** Porcentaje entero para la barra, o `null` si es indeterminado. */
  porcentaje(id: string): number | null {
    const avance = this.avances().get(id);
    return avance === undefined || avance === null ? null : Math.round(avance * 100);
  }

  tipoConexion(): Promise<TipoConexion> {
    return this.gestion.tipoConexion();
  }

  /** Descarga (o, en el navegador, abre) el PDF y actualiza la tarjeta. */
  async descargar(elemento: ElementoCatalogo): Promise<ElementoCatalogo> {
    if (this.descargando(elemento.id)) return elemento;
    this.fijarAvance(elemento.id, 0);
    try {
      const actualizado = await this.gestion.descargar(elemento, (fraccion) =>
        this.fijarAvance(elemento.id, fraccion),
      );
      this.reemplazar(actualizado);
      return actualizado;
    } finally {
      this.avances.update((actuales) => {
        const nuevos = new Map(actuales);
        nuevos.delete(elemento.id);
        return nuevos;
      });
    }
  }

  abrir(elemento: ElementoCatalogo): Promise<void> {
    return this.gestion.abrir(elemento);
  }

  /** Quita el PDF del teléfono. Sin conexión, la tarjeta desaparece de la lista. */
  async quitar(elemento: ElementoCatalogo): Promise<void> {
    const actualizado = await this.gestion.quitar(elemento);
    if (this.soloDescargados()) {
      this.lista.update((actuales) => actuales.filter((e) => e.id !== elemento.id));
    } else {
      this.reemplazar(actualizado);
    }
  }

  private fijarAvance(id: string, fraccion: number | null): void {
    this.avances.update((actuales) => new Map(actuales).set(id, fraccion));
  }

  private reemplazar(elemento: ElementoCatalogo): void {
    this.lista.update((actuales) => actuales.map((e) => (e.id === elemento.id ? elemento : e)));
  }
}
