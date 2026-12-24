import { ErrorApi } from '../../compartido/dominio/error-api';
import { ErrorSesionExpirada } from '../dominio/errores';
import { Sesion, Usuario } from '../dominio/sesion';
import { AlmacenSesion } from './puertos/almacen-sesion.puerto';
import { ApiUsuarios } from './puertos/api-usuarios.puerto';

export type OyenteSesion = (sesion: Sesion | null) => void;

/**
 * Sesión del Cliente en memoria y en el almacenamiento seguro (D-09, D-10, D-16).
 *
 * - `restaurar()` lee la sesión guardada una sola vez; sirve sin conexión aunque el
 *   token de acceso haya vencido (D-10).
 * - `renovar()` rota el token de renovación (D-09). Si varias solicitudes reciben
 *   `TOKEN_VENCIDO` a la vez, comparten una única renovación.
 * - En el navegador varias pestañas pueden compartir la sesión (D-203): antes de renovar se
 *   mira si otra ya lo hizo, para no usar un token gastado.
 * - Si la API rechaza la renovación (401 `TOKEN_INVALIDO`), borra solo la sesión; los
 *   datos locales y la futura cola de cambios en SQLite no se tocan.
 */
export class GestorSesion {
  private sesion: Sesion | null = null;
  private restauracion: Promise<Sesion | null> | null = null;
  private renovacionEnCurso: Promise<Sesion> | null = null;
  private readonly oyentes = new Set<OyenteSesion>();

  constructor(
    private readonly api: ApiUsuarios,
    private readonly almacen: AlmacenSesion,
  ) {}

  actual(): Sesion | null {
    return this.sesion;
  }

  /** `true` si el Cliente puede elegir «Mantener mi sesión» (solo en el navegador, D-203). */
  get eligeDuracion(): boolean {
    return this.almacen.eligeDuracion;
  }

  /** D-203: la próxima sesión que se inicie sobrevive (o no) al cerrar la pestaña. */
  mantenerSesion(valor: boolean): void {
    this.almacen.mantener(valor);
  }

  /** Lo que eligió en «Mantener mi sesión», también al volver de Google (D-207). */
  get mantieneSesion(): boolean {
    return this.almacen.mantenida;
  }

  /** Lee la sesión guardada en el dispositivo (una sola vez por arranque). */
  restaurar(): Promise<Sesion | null> {
    this.restauracion ??= this.almacen
      .leer()
      .catch(() => null)
      .then((guardada) => {
        // Una sesión iniciada mientras se leía el almacenamiento tiene prioridad.
        if (this.sesion === null && guardada !== null) this.cambiar(guardada);
        return this.sesion;
      });
    return this.restauracion;
  }

  async establecer(sesion: Sesion): Promise<void> {
    await this.almacen.guardar(sesion);
    this.restauracion = Promise.resolve(sesion);
    this.cambiar(sesion);
  }

  /** Actualiza los datos del usuario (por ejemplo, tras `GET /usuarios/yo`). */
  async actualizarUsuario(usuario: Usuario): Promise<void> {
    if (this.sesion === null) return;
    await this.establecer({ ...this.sesion, usuario });
  }

  /** Borra la sesión del dispositivo. Nunca falla: si el almacén falla, la olvida en memoria. */
  async borrar(): Promise<void> {
    const idUsuario = this.sesion?.usuario.id;
    this.restauracion = Promise.resolve(null);
    this.cambiar(null);
    try {
      const guardada = await this.almacen.leer();
      if (guardada !== null && idUsuario !== undefined && guardada.usuario.id !== idUsuario) {
        // Otra pestaña ingresó con otra cuenta: su sesión no se toca y se lee la próxima vez.
        this.restauracion = null;
        return;
      }
      await this.almacen.borrar();
    } catch {
      // La sesión ya no está en memoria; el próximo arranque la intentará leer y validar.
    }
  }

  /**
   * Renueva la sesión con rotación (D-09).
   *
   * @param tokenAccesoUsado token con el que falló la solicitud. Si ya hay otro más
   * nuevo (otra solicitud renovó antes), se devuelve la sesión actual sin renovar.
   */
  renovar(tokenAccesoUsado?: string): Promise<Sesion> {
    if (this.renovacionEnCurso) return this.renovacionEnCurso;
    const sesion = this.sesion;
    if (sesion === null) return Promise.reject(new ErrorSesionExpirada());
    if (tokenAccesoUsado !== undefined && sesion.tokenAcceso !== tokenAccesoUsado) {
      return Promise.resolve(sesion);
    }

    this.renovacionEnCurso = this.almacen.enExclusiva(async () => {
      try {
        const vigente = await this.masReciente(sesion);
        // Otra pestaña acaba de renovar: se usa su sesión si su token de acceso aún sirve.
        if (vigente !== sesion && Date.parse(vigente.venceAccesoEn) > Date.now()) {
          this.restauracion = Promise.resolve(vigente);
          this.cambiar(vigente);
          return vigente;
        }
        const nueva = await this.api.renovar(vigente.tokenRenovacion);
        await this.establecer(nueva);
        return nueva;
      } catch (error) {
        // 401 TOKEN_INVALIDO (vencido, revocado o reutilizado) o 400: hay que ingresar de nuevo.
        if (error instanceof ErrorApi && (error.estado === 401 || error.estado === 400)) {
          await this.borrar();
          throw new ErrorSesionExpirada();
        }
        // Sin conexión, 429 u otro fallo temporal: se conserva la sesión (D-10).
        throw error;
      }
    }).finally(() => {
      this.renovacionEnCurso = null;
    });
    return this.renovacionEnCurso;
  }

  /** Escucha los cambios de sesión; devuelve la función para dejar de escuchar. */
  suscribir(oyente: OyenteSesion): () => void {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  }

  /**
   * La sesión guardada, si otra pestaña la renovó después de que esta la leyera; si no, la misma.
   * Si la guardada es de otra cuenta, la de esta pestaña ya terminó.
   */
  private async masReciente(sesion: Sesion): Promise<Sesion> {
    const guardada = await this.almacen.leer().catch(() => null);
    if (guardada === null || guardada.tokenRenovacion === sesion.tokenRenovacion) return sesion;
    if (guardada.usuario.id !== sesion.usuario.id) throw new ErrorSesionExpirada();
    return guardada;
  }

  private cambiar(sesion: Sesion | null): void {
    this.sesion = sesion;
    for (const oyente of this.oyentes) oyente(sesion);
  }
}
