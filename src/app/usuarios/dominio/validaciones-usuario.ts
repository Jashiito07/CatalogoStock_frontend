/**
 * Reglas de validación del registro, del ingreso y de la recuperación y el cambio de clave
 * (contratos usuarios.md, «Validaciones», y recuperacion-clave.md; RNF-03, RF-USU-05). Son las mismas que aplica la API: la app avisa antes, pero el servidor valida
 * siempre. TypeScript puro, sin frameworks (RNF-14).
 */
import { largoCorrecto } from './paises-celular';

export const MENSAJES_VALIDACION = {
  nombre: 'Ingrese su nombre (2 a 100 caracteres).',
  correo: 'Ingrese un correo válido.',
  telefono:
    'Revisa el país y escribe el celular completo. En Ecuador son 10 números, por ejemplo 0991234567.',
  clave: 'La clave debe tener entre 8 y 72 caracteres, con letras y números.',
  confirmacionClave: 'Las claves no coinciden.',
  aceptaPrivacidad: 'Debe aceptar el aviso de privacidad para crear su cuenta.',
  declaraMayorEdad: 'Confirma que eres mayor de 18 años y que tus datos son verdaderos.',
  correoIngreso: 'Ingrese su correo.',
  claveIngreso: 'Ingrese su clave.',
  codigoRecuperacion: 'El código tiene 6 dígitos.',
  claveActual: 'Ingrese su clave actual.',
  claveNuevaIgual: 'La clave nueva debe ser distinta de la actual.',
  fechaNacimiento: 'Ingresa tu fecha de nacimiento.',
  fechaNacimientoInvalida: 'Ingresa una fecha de nacimiento válida.',
  menorDeEdad: 'Debes ser mayor de 18 años para crear una cuenta.',
} as const;

/** D-72: edad mínima y máxima aceptadas en el registro. */
export const EDAD_MINIMA = 18;
export const EDAD_MAXIMA = 120;

/** Ecuador continental: UTC−5 todo el año. */
const DESFASE_ECUADOR_MS = -5 * 60 * 60 * 1000;
const FORMATO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

interface FechaCivil {
  readonly anio: number;
  readonly mes: number;
  readonly dia: number;
}

function fechaEnEcuador(instante: Date): FechaCivil {
  const local = new Date(instante.getTime() + DESFASE_ECUADOR_MS);
  return { anio: local.getUTCFullYear(), mes: local.getUTCMonth() + 1, dia: local.getUTCDate() };
}

function leerFecha(texto: string): FechaCivil | null {
  const partes = FORMATO_FECHA.exec(texto.trim());
  if (partes === null) return null;
  const fecha = { anio: Number(partes[1]), mes: Number(partes[2]), dia: Number(partes[3]) };
  const comprobacion = new Date(Date.UTC(fecha.anio, fecha.mes - 1, fecha.dia));
  return comprobacion.getUTCFullYear() === fecha.anio &&
    comprobacion.getUTCMonth() === fecha.mes - 1 &&
    comprobacion.getUTCDate() === fecha.dia
    ? fecha
    : null;
}

function edadCumplida(nacimiento: FechaCivil, hoy: FechaCivil): number {
  const cumplio = hoy.mes > nacimiento.mes || (hoy.mes === nacimiento.mes && hoy.dia >= nacimiento.dia);
  return hoy.anio - nacimiento.anio - (cumplio ? 0 : 1);
}

/**
 * D-72: mensaje de error de la fecha de nacimiento (`AAAA-MM-DD`) o `null` si es de un
 * mayor de 18 años. Usa la fecha de Ecuador, igual que la API.
 */
export function problemaFechaNacimiento(texto: string, ahora: Date): string | null {
  const fecha = leerFecha(texto);
  if (fecha === null) return MENSAJES_VALIDACION.fechaNacimiento;
  const hoy = fechaEnEcuador(ahora);
  const futura = fecha.anio * 10000 + fecha.mes * 100 + fecha.dia > hoy.anio * 10000 + hoy.mes * 100 + hoy.dia;
  const edad = edadCumplida(fecha, hoy);
  if (futura || edad > EDAD_MAXIMA) return MENSAJES_VALIDACION.fechaNacimientoInvalida;
  if (edad < EDAD_MINIMA) return MENSAJES_VALIDACION.menorDeEdad;
  return null;
}

/**
 * Convierte la fecha escrita en el formulario (`dd/mm/aaaa`) a `AAAA-MM-DD`. Si no tiene ese
 * formato, devuelve el texto tal cual para que la validación diga qué falta.
 */
export function desdeFechaEscrita(texto: string): string {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  return partes ? `${partes[3]}-${partes[2]}-${partes[1]}` : texto.trim();
}

/** Fecha local de un `Date` del calendario como `AAAA-MM-DD` (sin cambiar de día por la zona horaria). */
export function aFechaIso(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export const LONGITUD_MINIMA_NOMBRE = 2;
export const LONGITUD_MAXIMA_NOMBRE = 100;
export const LONGITUD_MAXIMA_CORREO = 254;
export const LONGITUD_MINIMA_CLAVE = 8;
/** Límite de bcrypt (D-08). */
export const LONGITUD_MAXIMA_CLAVE = 72;
/** bcrypt solo usa los primeros 72 bytes en UTF-8 (D-22). */
export const BYTES_MAXIMOS_CLAVE = 72;

/** Formato práctico de correo, idéntico al del backend. */
const FORMATO_CORREO =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const CELULAR_NACIONAL = /^09(\d{8})$/;
const CELULAR_E164 = /^\+5939(\d{8})$/;
/** Número de otro país en E.164 (de 8 a 15 dígitos con el código del país). */
const CELULAR_OTRO_PAIS = /^\+(?!593)[1-9]\d{7,14}$/;
const SEPARADORES_TELEFONO = /[\s-]/g;
const TIENE_LETRA = /\p{L}/u;
const TIENE_NUMERO = /\p{Nd}/u;

const codificador = new TextEncoder();

/** Cuenta puntos de código, no unidades UTF-16 (tildes, eñes y emojis cuentan uno). */
function longitudEnCaracteres(texto: string): number {
  return [...texto].length;
}

/** Nombre: obligatorio, 2 a 100 caracteres tras recortar espacios. */
export function esNombreValido(nombre: string): boolean {
  const longitud = longitudEnCaracteres(nombre.trim());
  return longitud >= LONGITUD_MINIMA_NOMBRE && longitud <= LONGITUD_MAXIMA_NOMBRE;
}

/** El correo se recorta y se compara en minúsculas, como en la API. */
export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** Correo: formato válido y máximo 254 caracteres. */
export function esCorreoValido(correo: string): boolean {
  const normalizado = normalizarCorreo(correo);
  return (
    normalizado.length > 0 &&
    normalizado.length <= LONGITUD_MAXIMA_CORREO &&
    !normalizado.includes('..') &&
    FORMATO_CORREO.test(normalizado)
  );
}

/**
 * Teléfono (D-14, D-184): celular de Ecuador (`09XXXXXXXX` o `+5939XXXXXXXX`) o de otro país con su
 * código (`+34…` o `0034…`), ignorando espacios y guiones, y con la cantidad de números de ese país
 * cuando se conoce (D-190). Devuelve E.164 o `null` si no es válido.
 */
export function normalizarTelefono(telefono: string): string | null {
  const limpio = telefono.replace(SEPARADORES_TELEFONO, '').replace(/^00(?=[1-9])/, '+');
  if (CELULAR_OTRO_PAIS.test(limpio)) return largoCorrecto(limpio) ? limpio : null;
  const coincidencia = CELULAR_NACIONAL.exec(limpio) ?? CELULAR_E164.exec(limpio);
  return coincidencia ? `+5939${coincidencia[1]}` : null;
}

export function esTelefonoValido(telefono: string): boolean {
  return normalizarTelefono(telefono) !== null;
}

/** Bytes que ocupa el texto en UTF-8. */
export function bytesUtf8(texto: string): number {
  return codificador.encode(texto).length;
}

/**
 * Clave: 8 a 72 caracteres, al menos una letra y un número, y como máximo 72 bytes en
 * UTF-8 (D-22). No se recorta ni se normaliza.
 */
export function esClaveValida(clave: string): boolean {
  const longitud = longitudEnCaracteres(clave);
  return (
    longitud >= LONGITUD_MINIMA_CLAVE &&
    longitud <= LONGITUD_MAXIMA_CLAVE &&
    bytesUtf8(clave) <= BYTES_MAXIMOS_CLAVE &&
    TIENE_LETRA.test(clave) &&
    TIENE_NUMERO.test(clave)
  );
}

export interface DatosFormularioRegistro {
  readonly nombre: string;
  readonly correo: string;
  readonly telefono: string;
  readonly clave: string;
  readonly confirmacionClave: string;
  /** D-72: `AAAA-MM-DD`. */
  readonly fechaNacimiento: string;
  /** D-85: «Declaro que soy mayor de 18 años y que mis datos son verdaderos». */
  readonly declaraMayorEdad: boolean;
  readonly aceptaPrivacidad: boolean;
}

export type CampoRegistro = keyof DatosFormularioRegistro;

/** Errores por campo del formulario de registro; vacío si todo es válido. */
export function validarRegistro(
  datos: DatosFormularioRegistro,
  ahora: Date = new Date(),
): Partial<Record<CampoRegistro, string>> {
  const errores: Partial<Record<CampoRegistro, string>> = {};
  if (!esNombreValido(datos.nombre)) errores.nombre = MENSAJES_VALIDACION.nombre;
  if (!esCorreoValido(datos.correo)) errores.correo = MENSAJES_VALIDACION.correo;
  if (!esTelefonoValido(datos.telefono)) errores.telefono = MENSAJES_VALIDACION.telefono;
  if (!esClaveValida(datos.clave)) errores.clave = MENSAJES_VALIDACION.clave;
  if (datos.confirmacionClave !== datos.clave) {
    errores.confirmacionClave = MENSAJES_VALIDACION.confirmacionClave;
  }
  const fecha = problemaFechaNacimiento(datos.fechaNacimiento, ahora);
  if (fecha !== null) errores.fechaNacimiento = fecha;
  if (datos.declaraMayorEdad !== true) {
    errores.declaraMayorEdad = MENSAJES_VALIDACION.declaraMayorEdad;
  }
  if (datos.aceptaPrivacidad !== true) {
    errores.aceptaPrivacidad = MENSAJES_VALIDACION.aceptaPrivacidad;
  }
  return errores;
}

/** D-83: datos que completa quien crea la cuenta con Google (nombre y correo vienen de Google). */
export interface DatosCompletarGoogle {
  readonly nombre: string;
  readonly telefono: string;
  /** `AAAA-MM-DD`. */
  readonly fechaNacimiento: string;
  readonly declaraMayorEdad: boolean;
  readonly aceptaPrivacidad: boolean;
}

export type CampoCompletarGoogle = keyof DatosCompletarGoogle;

/** Errores por campo del registro con Google; vacío si todo es válido (mismas reglas que la API). */
export function validarCompletarGoogle(
  datos: DatosCompletarGoogle,
  ahora: Date = new Date(),
): Partial<Record<CampoCompletarGoogle, string>> {
  const errores: Partial<Record<CampoCompletarGoogle, string>> = {};
  if (!esNombreValido(datos.nombre)) errores.nombre = MENSAJES_VALIDACION.nombre;
  if (!esTelefonoValido(datos.telefono)) errores.telefono = MENSAJES_VALIDACION.telefono;
  const fecha = problemaFechaNacimiento(datos.fechaNacimiento, ahora);
  if (fecha !== null) errores.fechaNacimiento = fecha;
  if (datos.declaraMayorEdad !== true) errores.declaraMayorEdad = MENSAJES_VALIDACION.declaraMayorEdad;
  if (datos.aceptaPrivacidad !== true) errores.aceptaPrivacidad = MENSAJES_VALIDACION.aceptaPrivacidad;
  return errores;
}

/** D-71: datos que el Cliente puede editar desde «Cuenta». */
export interface DatosFormularioMisDatos {
  readonly nombre: string;
  readonly telefono: string;
}

export type CampoMisDatos = keyof DatosFormularioMisDatos;

/** Errores por campo de «Editar mis datos»; vacío si todo es válido. */
export function validarMisDatos(
  datos: DatosFormularioMisDatos,
): Partial<Record<CampoMisDatos, string>> {
  const errores: Partial<Record<CampoMisDatos, string>> = {};
  if (!esNombreValido(datos.nombre)) errores.nombre = MENSAJES_VALIDACION.nombre;
  if (!esTelefonoValido(datos.telefono)) errores.telefono = MENSAJES_VALIDACION.telefono;
  return errores;
}

/** Código de recuperación (RF-USU-05, D-39): exactamente 6 dígitos. */
const FORMATO_CODIGO_RECUPERACION = /^\d{6}$/u;

/** Quita los espacios que el Cliente pueda copiar junto con el código. */
export function normalizarCodigoRecuperacion(codigo: string): string {
  return codigo.replace(/\s/gu, '');
}

export function esCodigoRecuperacionValido(codigo: string): boolean {
  return FORMATO_CODIGO_RECUPERACION.test(normalizarCodigoRecuperacion(codigo));
}

export interface DatosFormularioRecuperacion {
  readonly correo: string;
  readonly codigo: string;
  readonly claveNueva: string;
  readonly confirmacionClave: string;
}

export type CampoRecuperacion = keyof DatosFormularioRecuperacion;

/**
 * Errores por campo de «Recuperar clave» (contrato recuperacion-clave.md,
 * `POST /autenticacion/recuperacion`); vacío si todo es válido.
 */
export function validarRecuperacion(
  datos: DatosFormularioRecuperacion,
): Partial<Record<CampoRecuperacion, string>> {
  const errores: Partial<Record<CampoRecuperacion, string>> = {};
  if (!esCorreoValido(datos.correo)) errores.correo = MENSAJES_VALIDACION.correo;
  if (!esCodigoRecuperacionValido(datos.codigo)) {
    errores.codigo = MENSAJES_VALIDACION.codigoRecuperacion;
  }
  if (!esClaveValida(datos.claveNueva)) errores.claveNueva = MENSAJES_VALIDACION.clave;
  if (datos.confirmacionClave !== datos.claveNueva) {
    errores.confirmacionClave = MENSAJES_VALIDACION.confirmacionClave;
  }
  return errores;
}

export interface DatosFormularioCambioClave {
  readonly claveActual: string;
  readonly claveNueva: string;
  readonly confirmacionClave: string;
}

export type CampoCambioClave = keyof DatosFormularioCambioClave;

/**
 * Errores por campo de «Cambiar mi clave» (contrato recuperacion-clave.md,
 * `POST /usuarios/yo/clave`): la clave nueva cumple las reglas y es distinta de la actual.
 */
export function validarCambioClave(
  datos: DatosFormularioCambioClave,
): Partial<Record<CampoCambioClave, string>> {
  const errores: Partial<Record<CampoCambioClave, string>> = {};
  if (datos.claveActual.length === 0) errores.claveActual = MENSAJES_VALIDACION.claveActual;
  if (!esClaveValida(datos.claveNueva)) {
    errores.claveNueva = MENSAJES_VALIDACION.clave;
  } else if (datos.claveNueva === datos.claveActual) {
    errores.claveNueva = MENSAJES_VALIDACION.claveNuevaIgual;
  }
  if (datos.confirmacionClave !== datos.claveNueva) {
    errores.confirmacionClave = MENSAJES_VALIDACION.confirmacionClave;
  }
  return errores;
}