import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../../dominio/errores';
import { MENSAJES_VALIDACION } from '../../dominio/validaciones-usuario';
import { GestorSesion } from '../gestor-sesion';
import { ApiUsuarios } from '../puertos/api-usuarios.puerto';

/**
 * El Cliente elimina su cuenta desde la app (RF-USU-06, PA-21, requisito de Google Play;
 * contrato cuenta-y-politicas §1). Confirma con su clave, exige conexión y, si la API
 * responde 204, borra la sesión del dispositivo: la cuenta ya no existe en el servidor.
 * Si falla (clave incorrecta, 429, sin conexión), la sesión se conserva.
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
    if (usuarioId !== null) {
      // La cuenta ya se eliminó en el servidor: un fallo local no debe impedir salir.
      await Promise.allSettled(this.limpiezas.map((limpiar) => limpiar(usuarioId)));
    }
    await this.gestor.borrar();
  }
}
