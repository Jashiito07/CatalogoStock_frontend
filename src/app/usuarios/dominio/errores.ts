/**
 * Errores propios del módulo usuarios. Los errores de la API (`ErrorApi`,
 * `ErrorSinConexion`) están en `compartido/dominio/error-api.ts`. TypeScript puro.
 */

/**
 * La sesión ya no se puede renovar (401 `TOKEN_INVALIDO` o no hay sesión):
 * hay que volver a ingresar.
 */
export class ErrorSesionExpirada extends Error {
  constructor() {
    super('La sesión terminó. Vuelva a iniciar sesión.');
    this.name = 'ErrorSesionExpirada';
  }
}

/** El formulario no cumple las reglas del contrato; no se llamó a la API. */
export class ErrorDatosFormulario extends Error {
  constructor(readonly errores: Readonly<Record<string, string>>) {
    super('Revise los datos del formulario.');
    this.name = 'ErrorDatosFormulario';
  }
}

/** D-83: la persona cerró la ventana de Google sin elegir una cuenta. No se muestra error. */
export class ErrorGoogleCancelado extends Error {
  constructor() {
    super('Ingreso con Google cancelado.');
    this.name = 'ErrorGoogleCancelado';
  }
}

/** D-83: Google no entregó el comprobante (cuenta del dispositivo o configuración). */
export class ErrorGoogleNoDisponible extends Error {
  /**
   * @param detalle Motivo técnico que dio Google o el plugin (por ejemplo, «[28444] Developer
   *   console is not set up correctly»). Solo se muestra en las compilaciones de prueba.
   */
  constructor(readonly detalle: string | null = null) {
    super('No pudimos conectar con tu cuenta de Google.');
    this.name = 'ErrorGoogleNoDisponible';
  }
}
