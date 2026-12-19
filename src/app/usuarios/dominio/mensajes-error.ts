import { CODIGOS_ERROR, ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { ErrorGoogleNoDisponible, ErrorSesionExpirada } from './errores';

/** Dónde ocurrió el error: cambia el mensaje de «sin conexión». */
export type ContextoError =
  | 'ingreso'
  | 'registro'
  | 'aviso'
  | 'clave'
  | 'verificacion'
  | 'recuperacionCorreo'
  | 'google'
  | 'general';

export const MENSAJES_ERROR = {
  credencialesInvalidas: 'Correo o clave incorrectos.',
  /** D-52: solo el ingreso de la app revela que el correo no tiene cuenta. */
  correoNoRegistrado: 'No existe una cuenta registrada con ese correo.',
  /** D-52: solo se avisa si la clave era correcta. */
  cuentaDesactivada: 'Tu cuenta está desactivada. Contacta a tu vendedor.',
  correoYaRegistrado: 'Ya existe una cuenta con ese correo. Inicie sesión o use otro correo.',
  privacidadNoAceptada: 'Debe aceptar el aviso de privacidad para crear su cuenta.',
  privacidadDesactualizada:
    'El aviso de privacidad cambió. Léalo de nuevo y acéptelo para continuar.',
  demasiadasSolicitudes: 'Demasiados intentos. Espere un momento e inténtelo de nuevo.',
  datosInvalidos: 'Revise los datos del formulario.',
  noAutorizado: 'No tiene permiso para esta acción.',
  noEncontrado: 'No encontrado.',
  sesionExpirada: 'Su sesión terminó. Vuelva a iniciar sesión.',
  primerIngresoSinConexion: 'Necesitas conexión para iniciar sesión por primera vez.',
  registroSinConexion: 'Necesitas conexión para crear tu cuenta.',
  avisoSinConexion:
    'No se pudo cargar el aviso de privacidad. Revisa tu conexión e inténtalo de nuevo.',
  /** Recuperación y cambio de clave sin conexión (recuperacion-clave.md, «App móvil»). */
  claveSinConexion: 'Necesitas conexión para cambiar tu clave.',
  /** Mensaje único de 422 `CODIGO_INVALIDO`: no revela el motivo (RF-USU-05). */
  codigoInvalido: 'El código no es válido o ya venció. Pide uno nuevo a tu vendedor.',
  claveActualIncorrecta: 'La clave actual no es correcta.',
  /** Verificación del correo y recuperación por correo (correo.md, RF-USU-05, D-50). */
  verificacionSinConexion: 'Necesitas conexión para verificar tu correo.',
  codigoCorreoInvalido: 'El código no es válido o ya venció. Pide uno nuevo.',
  correoNoDisponible: 'No pudimos enviar el correo, intenta de nuevo.',
  correoYaVerificado: 'Tu correo ya está verificado.',
  /** Respuesta idéntica exista o no la cuenta, para no revelar qué correos están registrados. */
  recuperacionSolicitada: 'Si el correo está registrado y verificado, te enviamos un código.',
  sinConexion: 'No hay conexión con el servidor. Inténtalo de nuevo.',
  /** google-y-verificacion.md (D-83). */
  googleSinConexion: 'Necesitas conexión para continuar con Google.',
  googleNoDisponible:
    'No pudimos conectar con tu cuenta de Google. Revisa que el teléfono tenga una cuenta de Google o ingresa con tu correo.',
  tokenGoogleInvalido: 'No pudimos comprobar tu cuenta de Google. Inténtalo de nuevo.',
  correoGoogleNoVerificado:
    'Tu cuenta de Google no tiene el correo verificado. Usa otra cuenta o crea una con tu correo.',
  googleNoConfigurado: 'El ingreso con Google no está disponible por ahora. Ingresa con tu correo y clave.',
  vendedorConGoogle: 'Esta cuenta es la del vendedor: ingresa desde el panel web.',
  inesperado: 'No se pudo completar la operación. Inténtalo de nuevo.',
} as const;

/**
 * Traduce un error a un mensaje en español, sin detalles técnicos, para mostrarlo al
 * Cliente (contrato de usuarios, «Comportamiento esperado de las apps»).
 */
export function mensajeDeError(error: unknown, contexto: ContextoError = 'general'): string {
  if (error instanceof ErrorSinConexion) {
    switch (contexto) {
      case 'ingreso':
        return MENSAJES_ERROR.primerIngresoSinConexion;
      case 'registro':
        return MENSAJES_ERROR.registroSinConexion;
      case 'aviso':
        return MENSAJES_ERROR.avisoSinConexion;
      case 'clave':
      case 'recuperacionCorreo':
        return MENSAJES_ERROR.claveSinConexion;
      case 'verificacion':
        return MENSAJES_ERROR.verificacionSinConexion;
      case 'google':
        return MENSAJES_ERROR.googleSinConexion;
      default:
        return MENSAJES_ERROR.sinConexion;
    }
  }
  if (error instanceof ErrorSesionExpirada) return MENSAJES_ERROR.sesionExpirada;
  if (error instanceof ErrorGoogleNoDisponible) return MENSAJES_ERROR.googleNoDisponible;
  if (!(error instanceof ErrorApi)) return MENSAJES_ERROR.inesperado;
  // D-83: errores propios del ingreso con Google.
  if (error.codigo === CODIGOS_ERROR.googleNoConfigurado) return MENSAJES_ERROR.googleNoConfigurado;
  if (error.codigo === CODIGOS_ERROR.tokenGoogleInvalido) return MENSAJES_ERROR.tokenGoogleInvalido;
  if (error.codigo === CODIGOS_ERROR.correoGoogleNoVerificado) {
    return MENSAJES_ERROR.correoGoogleNoVerificado;
  }
  if (contexto === 'google' && error.codigo === CODIGOS_ERROR.noAutorizado) {
    return MENSAJES_ERROR.vendedorConGoogle;
  }
  // 503: el servicio de correo falló; no se pierde nada y se puede reintentar.
  if (error.codigo === CODIGOS_ERROR.correoNoDisponible || error.estado === 503) {
    return MENSAJES_ERROR.correoNoDisponible;
  }

  switch (error.codigo) {
    // D-19 / D-52: clave incorrecta o rol no permitido comparten un mensaje; el correo sin
    // cuenta y la cuenta desactivada (con clave correcta) tienen el suyo en la app.
    case CODIGOS_ERROR.credencialesInvalidas:
      return MENSAJES_ERROR.credencialesInvalidas;
    case CODIGOS_ERROR.correoNoRegistrado:
      return MENSAJES_ERROR.correoNoRegistrado;
    case CODIGOS_ERROR.cuentaDesactivada:
      return MENSAJES_ERROR.cuentaDesactivada;
    case CODIGOS_ERROR.correoYaRegistrado:
      return MENSAJES_ERROR.correoYaRegistrado;
    case CODIGOS_ERROR.privacidadNoAceptada:
      return MENSAJES_ERROR.privacidadNoAceptada;
    case CODIGOS_ERROR.privacidadDesactualizada:
      return MENSAJES_ERROR.privacidadDesactualizada;
    case CODIGOS_ERROR.demasiadasSolicitudes: {
      const segundos = error.reintentarEnSegundos;
      return segundos === null
        ? MENSAJES_ERROR.demasiadasSolicitudes
        : `${MENSAJES_ERROR.demasiadasSolicitudes} (${segundos} s)`;
    }
    case CODIGOS_ERROR.datosInvalidos:
      return MENSAJES_ERROR.datosInvalidos;
    case CODIGOS_ERROR.tokenInvalido:
    case CODIGOS_ERROR.noAutenticado:
    case CODIGOS_ERROR.tokenVencido:
      return MENSAJES_ERROR.sesionExpirada;
    case CODIGOS_ERROR.noAutorizado:
      return MENSAJES_ERROR.noAutorizado;
    case CODIGOS_ERROR.noEncontrado:
      return MENSAJES_ERROR.noEncontrado;
    case CODIGOS_ERROR.codigoInvalido:
      // El mensaje de la recuperación asistida menciona al vendedor; el de correo, no.
      return contexto === 'verificacion' || contexto === 'recuperacionCorreo'
        ? MENSAJES_ERROR.codigoCorreoInvalido
        : MENSAJES_ERROR.codigoInvalido;
    case CODIGOS_ERROR.correoYaVerificado:
      return MENSAJES_ERROR.correoYaVerificado;
    case CODIGOS_ERROR.claveActualIncorrecta:
      return MENSAJES_ERROR.claveActualIncorrecta;
    default:
      return MENSAJES_ERROR.inesperado;
  }
}

/** Intentos fallidos admitidos por código (correo.md, regla 3). */
export const INTENTOS_MAXIMOS_CODIGO = 5;

/**
 * Mensaje de un 422 `CODIGO_INVALIDO` con los intentos que se llevan con este código. El
 * servidor no informa el contador (para no revelar el motivo), así que la app cuenta
 * localmente los fallos desde que se envió el código.
 */
export function mensajeCodigoIncorrecto(intentosFallidos: number): string {
  if (intentosFallidos >= INTENTOS_MAXIMOS_CODIGO) {
    return `${MENSAJES_ERROR.codigoCorreoInvalido} Agotaste los ${INTENTOS_MAXIMOS_CODIGO} intentos de este código.`;
  }
  return `${MENSAJES_ERROR.codigoCorreoInvalido} Intento ${intentosFallidos} de ${INTENTOS_MAXIMOS_CODIGO}.`;
}
