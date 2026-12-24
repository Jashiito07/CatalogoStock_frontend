import { Conectividad } from '../../../compartido/aplicacion/puertos/conectividad.puerto';
import { CODIGOS_ERROR, ErrorApi, ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../../dominio/errores';
import { Sesion } from '../../dominio/sesion';
import {
  DatosCompletarGoogle,
  normalizarTelefono,
  validarCompletarGoogle,
} from '../../dominio/validaciones-usuario';
import { GestorSesion } from '../gestor-sesion';
import { ApiUsuarios, SolicitudGoogle } from '../puertos/api-usuarios.puerto';
import { ProveedorGoogle } from '../puertos/proveedor-google.puerto';

/** Cuenta nueva con Google: faltan los datos que Google no entrega (422 `REGISTRO_INCOMPLETO`). */
export interface RegistroGooglePendiente {
  readonly idToken: string;
  readonly nombre: string;
  readonly correo: string;
}

export type ResultadoGoogle =
  | { readonly tipo: 'sesion'; readonly sesion: Sesion }
  | { readonly tipo: 'completar'; readonly pendiente: RegistroGooglePendiente }
  /** D-183: la cuenta tiene clave propia; se ingresa con ella. */
  | { readonly tipo: 'clavePropia'; readonly correo: string };

/**
 * Ingreso y registro con Google en la app (D-83; contrato google-y-verificacion). Pide el
 * ID token a Google y lo envía al servidor, que lo verifica y decide. Si la cuenta es
 * nueva, devuelve lo necesario para completar el registro (celular, fecha de nacimiento,
 * declaración de mayoría de edad y aviso, D-72, D-85). Exige conexión.
 */
export class IngresarConGoogle {
  constructor(
    private readonly proveedor: ProveedorGoogle,
    private readonly api: ApiUsuarios,
    private readonly gestor: GestorSesion,
    private readonly conectividad: Conectividad,
  ) {}

  get disponible(): boolean {
    return this.proveedor.disponible;
  }

  /** D-207: la app volvió de Google; al llamar a `ejecutar` se termina el ingreso. */
  get vuelveDeGoogle(): boolean {
    return this.proveedor.vuelveDeGoogle;
  }

  /** Abre Google e intenta ingresar. */
  async ejecutar(): Promise<ResultadoGoogle> {
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    const idToken = await this.proveedor.obtenerIdToken();
    return this.enviar({ idToken });
  }

  /** Completa el registro de una cuenta nueva con los datos del formulario. */
  async completar(
    pendiente: RegistroGooglePendiente,
    datos: DatosCompletarGoogle,
    versionPrivacidad: string,
  ): Promise<Sesion> {
    const errores = validarCompletarGoogle(datos);
    if (Object.keys(errores).length > 0) throw new ErrorDatosFormulario(errores);
    if (!(await this.conectividad.estaConectado())) throw new ErrorSinConexion();
    const resultado = await this.enviar({
      idToken: pendiente.idToken,
      nombre: datos.nombre.trim(),
      telefono: normalizarTelefono(datos.telefono) ?? datos.telefono,
      fechaNacimiento: datos.fechaNacimiento.trim(),
      declaraMayorEdad: true,
      aceptaPrivacidad: true,
      versionPrivacidad,
    });
    if (resultado.tipo !== 'sesion') {
      throw new ErrorApi(422, CODIGOS_ERROR.registroIncompleto, 'Completa tus datos para crear la cuenta.');
    }
    return resultado.sesion;
  }

  private async enviar(solicitud: SolicitudGoogle): Promise<ResultadoGoogle> {
    try {
      const sesion = await this.api.ingresarConGoogle(solicitud);
      // Defensa adicional: la app es solo del Cliente (D-01); otro rol no se guarda.
      if (sesion.usuario.rol !== 'CLIENTE') {
        throw new ErrorApi(403, CODIGOS_ERROR.noAutorizado, 'Esta cuenta no puede usar la app.');
      }
      await this.gestor.establecer(sesion);
      return { tipo: 'sesion', sesion };
    } catch (error) {
      if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.cuentaConClavePropia) {
        const correo = error.detalles['correo'];
        return { tipo: 'clavePropia', correo: typeof correo === 'string' ? correo : '' };
      }
      if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.registroIncompleto) {
        const nombre = error.detalles['nombre'];
        const correo = error.detalles['correo'];
        return {
          tipo: 'completar',
          pendiente: {
            idToken: solicitud.idToken,
            nombre: typeof nombre === 'string' ? nombre : '',
            correo: typeof correo === 'string' ? correo : '',
          },
        };
      }
      throw error;
    }
  }
}
