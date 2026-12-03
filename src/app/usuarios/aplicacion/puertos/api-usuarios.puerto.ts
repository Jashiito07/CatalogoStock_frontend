import { AvisoPrivacidad } from '../../dominio/aviso-privacidad';
import { Sesion, Usuario } from '../../dominio/sesion';

/** Cuerpo de `POST /usuarios/registro` (contrato de usuarios). */
export interface SolicitudRegistro {
  readonly nombre: string;
  readonly correo: string;
  readonly telefono: string;
  readonly clave: string;
  /** D-72: `AAAA-MM-DD`. */
  readonly fechaNacimiento: string;
  readonly aceptaPrivacidad: true;
  readonly versionPrivacidad: string;
}

export interface Credenciales {
  readonly correo: string;
  readonly clave: string;
}

/** Cuerpo de `POST /autenticacion/recuperacion` (recuperacion-clave.md, RF-USU-05). */
export interface SolicitudRecuperacion {
  readonly correo: string;
  readonly codigo: string;
  readonly claveNueva: string;
}

/**
 * Cuerpo de `POST /usuarios/yo/clave` (recuperacion-clave.md). `tokenRenovacionActual`
 * identifica la sesión que se conserva; las demás se revocan.
 */
export interface SolicitudCambioClave {
  readonly claveActual: string;
  readonly claveNueva: string;
  readonly tokenRenovacionActual?: string;
}

/** Cuerpo de `PATCH /usuarios/yo` (perfil-cliente.md, D-71). */
export interface SolicitudMisDatos {
  readonly nombre: string;
  readonly telefono: string;
}

export type { AvisoPrivacidad };

/**
 * Puerto de la API de usuarios y autenticación. Los adaptadores lanzan `ErrorApi`
 * (respuesta con el formato del contrato) o `ErrorSinConexion` (sin respuesta).
 */
export interface ApiUsuarios {
  registrar(solicitud: SolicitudRegistro): Promise<Usuario>;
  /** Solo `POST /autenticacion/ingreso/cliente` (D-19). */
  ingresarCliente(credenciales: Credenciales): Promise<Sesion>;
  renovar(tokenRenovacion: string): Promise<Sesion>;
  salir(tokenRenovacion: string): Promise<void>;
  obtenerUsuarioActual(): Promise<Usuario>;
  /**
   * `POST /usuarios/yo/eliminacion` con `{ clave }` (RF-USU-06): elimina (anonimiza) la cuenta
   * del Cliente. Responde 204; la clave incorrecta llega como 422 `CLAVE_ACTUAL_INCORRECTA`.
   */
  eliminarMiCuenta(clave: string): Promise<void>;
  /** `PATCH /usuarios/yo` (D-71): el Cliente edita su nombre y su celular. */
  actualizarMisDatos(solicitud: SolicitudMisDatos): Promise<Usuario>;
  obtenerAvisoPrivacidad(): Promise<AvisoPrivacidad>;
  /** Público; responde 204 (RF-USU-05). */
  recuperarClave(solicitud: SolicitudRecuperacion): Promise<void>;
  /** Con sesión; responde 204 (RF-USU-05). */
  cambiarClave(solicitud: SolicitudCambioClave): Promise<void>;
  /**
   * `POST /usuarios/yo/correo/verificacion` (correo.md): envía un código al correo
   * registrado de la cuenta. Responde 204; 409, 429 y 503 llegan como `ErrorApi`.
   */
  solicitarVerificacionCorreo(): Promise<void>;
  /** `POST /usuarios/yo/correo/confirmacion` con `{ codigo }`; 204 marca el correo como verificado. */
  confirmarVerificacionCorreo(codigo: string): Promise<void>;
  /**
   * `POST /autenticacion/recuperacion/solicitud` (público, correo.md). Responde 204
   * siempre, exista o no la cuenta: no revela qué correos están registrados.
   */
  solicitarRecuperacionPorCorreo(correo: string): Promise<void>;
}
