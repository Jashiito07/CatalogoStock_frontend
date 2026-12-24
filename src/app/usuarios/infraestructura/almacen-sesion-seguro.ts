import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { Capacitor } from '@capacitor/core';

import { AlmacenSesion } from '../aplicacion/puertos/almacen-sesion.puerto';
import { esSesion, Sesion } from '../dominio/sesion';

/** Prefijo propio para no chocar con otros plugins que usen el almacenamiento seguro. */
export const PREFIJO_ALMACEN_SEGURO = 'catalogostock_';
export const CLAVE_SESION = 'sesion';
/** D-207: la casilla marcada se recuerda en la pestaña mientras se va a Google y se vuelve. */
const CLAVE_MANTENER = 'mantener';

/** Operaciones mínimas de un almacén clave-valor de texto. */
export interface AlmacenTexto {
  leer(clave: string): Promise<string | null>;
  escribir(clave: string, valor: string): Promise<void>;
  borrar(clave: string): Promise<void>;
}

/** Almacén de texto del navegador: además, decide cuánto dura y ordena a las pestañas (D-203). */
export interface AlmacenTextoConDuracion extends AlmacenTexto {
  mantener(valor: boolean): void;
  readonly mantenida: boolean;
  enExclusiva<T>(tarea: () => Promise<T>): Promise<T>;
}

/**
 * Android/iOS: `@aparajita/capacitor-secure-storage` (D-16), cifrado con el Keystore de
 * Android. El prefijo se fija una vez antes de usarlo.
 */
class AlmacenTextoSeguroNativo implements AlmacenTexto {
  private preparado: Promise<void> | null = null;

  private preparar(): Promise<void> {
    this.preparado ??= SecureStorage.setKeyPrefix(PREFIJO_ALMACEN_SEGURO).catch((error: unknown) => {
      this.preparado = null;
      throw error;
    });
    return this.preparado;
  }

  async leer(clave: string): Promise<string | null> {
    await this.preparar();
    return SecureStorage.getItem(clave);
  }

  async escribir(clave: string, valor: string): Promise<void> {
    await this.preparar();
    await SecureStorage.setItem(clave, valor);
  }

  async borrar(clave: string): Promise<void> {
    await this.preparar();
    await SecureStorage.removeItem(clave);
  }
}

/** Lo que se usa de `navigator.locks`; no existe en páginas sin HTTPS. */
export type Candados = Pick<LockManager, 'request'>;

/** Almacenes del navegador: el de la pestaña y el que comparten todas las pestañas del equipo. */
export interface AlmacenesNavegador {
  readonly pestania: Storage;
  readonly equipo: Storage;
  readonly candados?: Candados;
}

/**
 * Navegador: la app web publicada (D-161), que es la que se usa en el iPhone (D-203).
 *
 * - Por defecto usa `sessionStorage`: la sesión sobrevive a recargar la página y termina al
 *   cerrar la pestaña.
 * - Si el Cliente marca «Mantener mi sesión», usa `localStorage`: sigue abierta en ese equipo
 *   hasta que la cierre o pasen 7 días sin usarla (D-27).
 */
export class AlmacenTextoNavegador implements AlmacenTextoConDuracion {
  mantenida: boolean;

  constructor(private readonly almacenes: AlmacenesNavegador) {
    this.mantenida =
      almacenes.equipo.getItem(PREFIJO_ALMACEN_SEGURO + CLAVE_SESION) !== null ||
      almacenes.pestania.getItem(PREFIJO_ALMACEN_SEGURO + CLAVE_MANTENER) !== null;
  }

  mantener(valor: boolean): void {
    this.mantenida = valor;
    if (valor) this.almacenes.pestania.setItem(PREFIJO_ALMACEN_SEGURO + CLAVE_MANTENER, '1');
    else this.almacenes.pestania.removeItem(PREFIJO_ALMACEN_SEGURO + CLAVE_MANTENER);
  }

  async leer(clave: string): Promise<string | null> {
    const { pestania, equipo } = this.almacenes;
    return pestania.getItem(PREFIJO_ALMACEN_SEGURO + clave) ?? equipo.getItem(PREFIJO_ALMACEN_SEGURO + clave);
  }

  async escribir(clave: string, valor: string): Promise<void> {
    const { pestania, equipo } = this.almacenes;
    const [destino, otro] = this.mantenida ? [equipo, pestania] : [pestania, equipo];
    destino.setItem(PREFIJO_ALMACEN_SEGURO + clave, valor);
    otro.removeItem(PREFIJO_ALMACEN_SEGURO + clave);
  }

  async borrar(clave: string): Promise<void> {
    this.mantener(false);
    this.almacenes.pestania.removeItem(PREFIJO_ALMACEN_SEGURO + clave);
    this.almacenes.equipo.removeItem(PREFIJO_ALMACEN_SEGURO + clave);
  }

  async enExclusiva<T>(tarea: () => Promise<T>): Promise<T> {
    const { candados } = this.almacenes;
    return candados ? candados.request(PREFIJO_ALMACEN_SEGURO + CLAVE_SESION, tarea) : tarea();
  }
}

export function crearAlmacenTexto(
  esNativo = Capacitor.isNativePlatform(),
  almacenesNavegador: () => AlmacenesNavegador = () => ({
    pestania: sessionStorage,
    equipo: localStorage,
    candados: (navigator as Partial<Navigator>).locks,
  }),
): AlmacenTexto | AlmacenTextoConDuracion {
  return esNativo ? new AlmacenTextoSeguroNativo() : new AlmacenTextoNavegador(almacenesNavegador());
}

/**
 * Adaptador del puerto `AlmacenSesion` (D-16). Guarda la sesión como JSON; si al leerla
 * está dañada, la descarta.
 */
export class AlmacenSesionSeguro implements AlmacenSesion {
  private readonly conDuracion: AlmacenTextoConDuracion | null;
  readonly eligeDuracion: boolean;

  constructor(private readonly almacen: AlmacenTexto | AlmacenTextoConDuracion = crearAlmacenTexto()) {
    this.conDuracion = 'mantener' in almacen ? almacen : null;
    this.eligeDuracion = this.conDuracion !== null;
  }

  mantener(valor: boolean): void {
    this.conDuracion?.mantener(valor);
  }

  get mantenida(): boolean {
    return this.conDuracion?.mantenida ?? true;
  }

  enExclusiva<T>(tarea: () => Promise<T>): Promise<T> {
    return this.conDuracion ? this.conDuracion.enExclusiva(tarea) : tarea();
  }

  async leer(): Promise<Sesion | null> {
    const texto = await this.almacen.leer(CLAVE_SESION);
    if (texto === null) return null;
    try {
      const sesion: unknown = JSON.parse(texto);
      if (esSesion(sesion)) return sesion;
    } catch {
      // JSON dañado: se descarta abajo.
    }
    await this.almacen.borrar(CLAVE_SESION);
    return null;
  }

  async guardar(sesion: Sesion): Promise<void> {
    await this.almacen.escribir(CLAVE_SESION, JSON.stringify(sesion));
  }

  async borrar(): Promise<void> {
    await this.almacen.borrar(CLAVE_SESION);
  }
}
