import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../../dominio/errores';
import { Usuario } from '../../dominio/sesion';
import {
  DatosFormularioMisDatos,
  normalizarTelefono,
  validarMisDatos,
} from '../../dominio/validaciones-usuario';
import { GestorSesion } from '../gestor-sesion';
import { ApiUsuarios } from '../puertos/api-usuarios.puerto';

/**
 * El Cliente edita su nombre y su celular (D-71, perfil-cliente.md): valida igual que la
 * API, exige conexión, envía `PATCH /usuarios/yo` y guarda el usuario devuelto en la
 * sesión para que todas las pantallas lo vean.
 */
export class ActualizarMisDatos {
  constructor(
    private readonly api: ApiUsuarios,
    private readonly gestor: GestorSesion,
    private readonly conectividad: Conectividad,
  ) {}

  async ejecutar(datos: DatosFormularioMisDatos): Promise<Usuario> {
    const errores = validarMisDatos(datos);
    if (Object.keys(errores).length > 0) throw new ErrorDatosFormulario(errores);
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();

    const usuario = await this.api.actualizarMisDatos({
      nombre: datos.nombre.trim(),
      // validarMisDatos ya garantizó que el celular es válido (D-14).
      telefono: normalizarTelefono(datos.telefono) ?? datos.telefono,
    });
    await this.gestor.actualizarUsuario(usuario);
    return usuario;
  }
}
