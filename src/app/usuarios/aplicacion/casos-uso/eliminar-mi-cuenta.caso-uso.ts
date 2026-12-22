import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario, ErrorSesionExpirada } from '../../dominio/errores';
import {
  esCodigoRecuperacionValido,
  MENSAJES_VALIDACION,
  normalizarCodigoRecuperacion,
} from '../../dominio/validaciones-usuario';
import { Usuario } from '../../dominio/sesion';
import { GestorSesion } from '../gestor-sesion';
import { ApiUsuarios } from '../puertos/api-usuarios.puerto';

/**
 * El Cliente elimina su cuenta desde la app (RF-USU-06, PA-21, requisito de Google Play;
 * contrato cuenta-y-politicas §1). Confirma con su clave, exige conexión y, si la API
 * responde 204, borra la sesión del dispositivo: la cuenta ya no existe en el servidor.
 * Si falla (clave incorrecta, 429, sin conexión), la sesión se conserva.
 *
 * D-178: quien entró con Google no tiene clave; confirma con un código que llega a su correo.
 */
export class EliminarMiCuenta {
  constructor(
    private readonly api: ApiUsuarios,
    private readonly gestor: GestorSesion,
    private readonly conectividad: Conectividad,
    /** D-89: borran los datos locales de la cuenta (carrito y guardados). */
    private readonly limpiezas: readonly ((usuarioId: string) => Promise<void>)[] = [],
  ) {}

  async ejecutar(clave: string): Promise<void> {
    if (clave.length === 0) {
      throw new ErrorDatosFormulario({ clave: MENSAJES_VALIDACION.claveActual });
    }
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    const usuarioId = this.gestor.actual()?.usuario.id ?? null;
    await this.api.eliminarMiCuenta(clave);
    await this.salir(usuarioId);
  }

  /** Envía el código al correo de la cuenta con la sesión abierta. */
  async solicitarCodigo(): Promise<void> {
    const { correo } = this.usuarioActual();
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    await this.api.solicitarCodigoEliminacion(correo);
  }

  async ejecutarConCodigo(codigo: string): Promise<void> {
    if (!esCodigoRecuperacionValido(codigo)) {
      throw new ErrorDatosFormulario({ codigo: MENSAJES_VALIDACION.codigoRecuperacion });
    }
    const { id, correo } = this.usuarioActual();
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    await this.api.eliminarCuentaConCodigo(correo, normalizarCodigoRecuperacion(codigo));
    await this.salir(id);
  }

  private usuarioActual(): Usuario {
    const usuario = this.gestor.actual()?.usuario;
    if (!usuario) throw new ErrorSesionExpirada();
    return usuario;
  }

  private async salir(usuarioId: string | null): Promise<void> {
    if (usuarioId !== null) {
      // La cuenta ya se eliminó en el servidor: un fallo local no debe impedir salir.
      await Promise.allSettled(this.limpiezas.map((limpiar) => limpiar(usuarioId)));
    }
    await this.gestor.borrar();
  }
}
