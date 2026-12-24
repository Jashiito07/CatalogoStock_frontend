import { Sesion } from '../../dominio/sesion';

/**
 * Dónde se guarda la sesión en el dispositivo (D-16, D-203). En Android, almacenamiento seguro
 * (Keystore). En el navegador, solo la pestaña, salvo que el Cliente pida mantener su sesión.
 * Nunca `@capacitor/preferences` ni SQLite.
 */
export interface AlmacenSesion {
  /** `true` si el Cliente puede elegir cuánto dura (navegador); en Android siempre se mantiene. */
  readonly eligeDuracion: boolean;
  /** Decide si la próxima sesión que se guarde sobrevive al cerrar la pestaña (D-203). */
  mantener(valor: boolean): void;
  /** Lo último que se eligió; sobrevive al ir a Google y volver en la misma pestaña (D-207). */
  readonly mantenida: boolean;
  /** Devuelve la sesión guardada o `null` si no hay o está dañada. */
  leer(): Promise<Sesion | null>;
  guardar(sesion: Sesion): Promise<void>;
  borrar(): Promise<void>;
  /** Ejecuta la tarea sin que otra pestaña haga la suya a la vez, si el navegador lo permite. */
  enExclusiva<T>(tarea: () => Promise<T>): Promise<T>;
}
