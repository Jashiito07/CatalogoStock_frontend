import { computed, inject, Injectable, signal } from '@angular/core';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SincronizarCatalogo } from '../aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { CATALOGO_LOCAL, FOTOS_LOCALES } from '../productos.providers';
import { textoActualizado } from '../dominio/catalogo-local';

/** Cada cuánto se refresca el texto «Actualizado hace X». */
const INTERVALO_RELOJ_MS = 30_000;

/**
 * Estado del catálogo descargado para las pantallas (F4, D-81). Actualiza el catálogo al abrir
 * la app (cuando hay sesión), al volver la conexión y cuando la Clienta desliza hacia abajo.
 * `version` cambia tras cada descarga para que las pantallas vuelvan a leer de SQLite.
 */
@Injectable({ providedIn: 'root' })
export class EstadoCatalogoLocal {
  private readonly sincronizar = inject(SincronizarCatalogo);
  private readonly catalogo = inject(CATALOGO_LOCAL);
  private readonly fotos = inject(FOTOS_LOCALES);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly gestor = inject(GestorSesion);

  readonly enLinea = signal(true);
  readonly actualizando = signal(false);
  readonly actualizadoEn = signal<string | null>(null);
  readonly error = signal(false);
  /** Aumenta tras cada descarga correcta. */
  readonly version = signal(0);
  readonly guardaFotos = this.fotos.guardaEnDispositivo;
  readonly fotosGrandesPendientes = signal(0);
  readonly descargandoFotos = signal(false);
  readonly avanceFotos = signal<{ hechas: number; total: number } | null>(null);

  private readonly reloj = signal(Date.now());
  readonly textoActualizado = computed(() =>
    textoActualizado(this.actualizadoEn(), new Date(this.reloj())),
  );

  private iniciado = false;

  /** Se llama una vez al arrancar la app; no bloquea el arranque. */
  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    setInterval(() => this.reloj.set(Date.now()), INTERVALO_RELOJ_MS);
    void this.catalogo.actualizadoEn().then(
      (fecha) => this.actualizadoEn.set(fecha),
      () => undefined,
    );
    void this.conectividad.estaConectado().then((conectado) => {
      this.enLinea.set(conectado);
      if (conectado && this.gestor.actual() !== null) void this.actualizar();
    });
    void this.conectividad.alCambiar((conectado) => {
      this.enLinea.set(conectado);
      if (conectado && this.gestor.actual() !== null) void this.actualizar();
    });
    // Al restaurar o iniciar la sesión (el catálogo exige estar autenticado).
    this.gestor.suscribir((sesion) => {
      if (sesion !== null && this.enLinea()) void this.actualizar();
    });
  }

  /** Descarga el catálogo; no falla: deja `error` en verdadero si no se pudo. */
  async actualizar(): Promise<boolean> {
    this.actualizando.set(true);
    this.error.set(false);
    try {
      const resultado = await this.sincronizar.ejecutar();
      this.actualizadoEn.set(resultado.actualizadoEn);
      this.version.update((v) => v + 1);
      void this.contarFotosPendientes();
      return true;
    } catch {
      this.error.set(true);
      return false;
    } finally {
      this.actualizando.set(this.sincronizar.descargando);
    }
  }

  /** D-80: al abrir el detalle se guarda la foto grande (si hay conexión). */
  guardarFotoGrande(urlRemota: string | null): void {
    if (urlRemota === null || !this.guardaFotos || !this.enLinea()) return;
    void this.fotos.guardar(urlRemota).then(
      () => this.contarFotosPendientes(),
      () => undefined,
    );
  }

  /** «Descargar todas las fotos» (D-80). Devuelve cuántas fallaron. */
  async descargarFotosGrandes(): Promise<number> {
    this.descargandoFotos.set(true);
    this.avanceFotos.set(null);
    try {
      return await this.sincronizar.descargarFotosGrandes((hechas, total) =>
        this.avanceFotos.set({ hechas, total }),
      );
    } finally {
      this.descargandoFotos.set(false);
      this.avanceFotos.set(null);
      this.version.update((v) => v + 1);
      await this.contarFotosPendientes();
    }
  }

  async contarFotosPendientes(): Promise<void> {
    try {
      this.fotosGrandesPendientes.set((await this.sincronizar.fotosGrandesPendientes()).length);
    } catch {
      this.fotosGrandesPendientes.set(0);
    }
  }
}
