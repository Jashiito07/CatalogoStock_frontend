import {
  aFechaIso,
  desdeFechaEscrita,
  bytesUtf8,
  esClaveValida,
  esCodigoRecuperacionValido,
  esCorreoValido,
  esNombreValido,
  esTelefonoValido,
  MENSAJES_VALIDACION,
  normalizarCorreo,
  normalizarTelefono,
  problemaFechaNacimiento,
  validarCambioClave,
  validarCompletarGoogle,
  validarMisDatos,
  validarRecuperacion,
  validarRegistro,
} from './validaciones-usuario';

describe('Validaciones de usuario (contrato de usuarios, RNF-03)', () => {
  describe('nombre', () => {
    it('acepta de 2 a 100 caracteres tras recortar espacios', () => {
      expect(esNombreValido('Al')).toBe(true);
      expect(esNombreValido('  María Zambrano  ')).toBe(true);
      expect(esNombreValido('a'.repeat(100))).toBe(true);
    });

    it('rechaza vacío, un carácter o más de 100', () => {
      expect(esNombreValido('')).toBe(false);
      expect(esNombreValido('   A   ')).toBe(false);
      expect(esNombreValido('a'.repeat(101))).toBe(false);
    });

    it('cuenta caracteres con tilde o emoji como uno', () => {
      expect(esNombreValido('Ñ😀')).toBe(true);
      expect(esNombreValido('😀'.repeat(100))).toBe(true);
    });
  });

  describe('correo', () => {
    it('acepta correos válidos sin importar mayúsculas y espacios', () => {
      expect(esCorreoValido('Maria.Zambrano@correo.com')).toBe(true);
      expect(esCorreoValido('  ana@espam.edu.ec ')).toBe(true);
      expect(normalizarCorreo('  Maria@Correo.COM ')).toBe('maria@correo.com');
    });

    it.each(['', 'maria', 'maria@', 'maria@correo', 'ma ria@correo.com', 'a..b@correo.com', 'a@@b.com'])(
      'rechaza «%s»',
      (correo) => expect(esCorreoValido(correo)).toBe(false),
    );

    it('rechaza más de 254 caracteres', () => {
      expect(esCorreoValido(`${'a'.repeat(64)}@${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(70)}.com`)).toBe(false);
    });
  });

  describe('teléfono (D-14)', () => {
    it('acepta 09XXXXXXXX y +5939XXXXXXXX y normaliza a E.164', () => {
      expect(normalizarTelefono('0991234567')).toBe('+593991234567');
      expect(normalizarTelefono('099 123-4567')).toBe('+593991234567');
      expect(normalizarTelefono('+593 99 123 4567')).toBe('+593991234567');
    });

    it('D-184: acepta números de otros países con su código', () => {
      expect(normalizarTelefono('+34 612 345 678')).toBe('+34612345678');
      expect(normalizarTelefono('0034 612-345-678')).toBe('+34612345678');
      expect(normalizarTelefono('00593991234567')).toBe('+593991234567');
    });

    it.each(['052123456', '09912345', '09912345678', '34612345678', '+3461234', '+593521234567', 'abc'])(
      'rechaza «%s» (fijo, longitud o país distinto)',
      (telefono) => expect(esTelefonoValido(telefono)).toBe(false),
    );
  });

  describe('clave (D-08, D-22)', () => {
    it('acepta 8 a 72 caracteres con letras y números', () => {
      expect(esClaveValida('Catalogo2026')).toBe(true);
      expect(esClaveValida('abcdefg1')).toBe(true);
      expect(esClaveValida(`${'a'.repeat(71)}1`)).toBe(true);
    });

    it('rechaza corta, larga, sin letras o sin números', () => {
      expect(esClaveValida('abc1234')).toBe(false);
      expect(esClaveValida(`${'a'.repeat(72)}1`)).toBe(false);
      expect(esClaveValida('12345678')).toBe(false);
      expect(esClaveValida('abcdefgh')).toBe(false);
    });

    it('D-22: rechaza más de 72 bytes en UTF-8 aunque tenga menos de 72 caracteres', () => {
      const clave = `${'ñ'.repeat(36)}1`; // 37 caracteres, 73 bytes
      expect(bytesUtf8(clave)).toBe(73);
      expect(esClaveValida(clave)).toBe(false);
      expect(esClaveValida(`${'ñ'.repeat(35)}1`)).toBe(true);
    });
  });

  describe('formulario de registro', () => {
    const validos = {
      nombre: 'María Zambrano',
      correo: 'maria@correo.com',
      telefono: '0991234567',
      clave: 'Catalogo2026',
      confirmacionClave: 'Catalogo2026',
      fechaNacimiento: '1990-05-10',
      declaraMayorEdad: true,
      aceptaPrivacidad: true,
    };

    it('no devuelve errores con datos válidos', () => {
      expect(validarRegistro(validos)).toEqual({});
    });

    it('RNF-16: exige aceptar el aviso de privacidad', () => {
      expect(validarRegistro({ ...validos, aceptaPrivacidad: false })).toEqual({
        aceptaPrivacidad: MENSAJES_VALIDACION.aceptaPrivacidad,
      });
    });

    it('D-85: exige declarar la mayoría de edad', () => {
      expect(validarRegistro({ ...validos, declaraMayorEdad: false })).toEqual({
        declaraMayorEdad: 'Confirma que eres mayor de 18 años y que tus datos son verdaderos.',
      });
    });

    it('exige que la confirmación coincida con la clave', () => {
      expect(validarRegistro({ ...validos, confirmacionClave: 'Catalogo2027' })).toEqual({
        confirmacionClave: MENSAJES_VALIDACION.confirmacionClave,
      });
    });

    it('usa los mensajes del contrato', () => {
      const errores = validarRegistro({
        nombre: '',
        correo: 'x',
        telefono: '123',
        clave: 'corta',
        confirmacionClave: 'corta',
        fechaNacimiento: '',
        declaraMayorEdad: true,
        aceptaPrivacidad: true,
      });
      expect(errores).toEqual({
        nombre: 'Ingrese su nombre (2 a 100 caracteres).',
        correo: 'Ingrese un correo válido.',
        telefono: MENSAJES_VALIDACION.telefono,
        clave: 'La clave debe tener entre 8 y 72 caracteres, con letras y números.',
        fechaNacimiento: 'Ingresa tu fecha de nacimiento.',
      });
    });
  });
});

describe('D-72: fecha de nacimiento (mayor de 18 años, fecha de Ecuador)', () => {
  /** 2 de diciembre de 2026, 10:00 en Ecuador. */
  const AHORA = new Date('2026-12-02T15:00:00.000Z');

  it('acepta a quien cumple 18 hoy y rechaza a quien los cumple mañana', () => {
    expect(problemaFechaNacimiento('2008-12-02', AHORA)).toBeNull();
    expect(problemaFechaNacimiento('2008-12-03', AHORA)).toBe(MENSAJES_VALIDACION.menorDeEdad);
  });

  it('a las 23:00 del 1 de diciembre en Ecuador todavía no es 2 de diciembre', () => {
    expect(problemaFechaNacimiento('2008-12-02', new Date('2026-12-02T04:00:00.000Z'))).toBe(
      MENSAJES_VALIDACION.menorDeEdad,
    );
  });

  it.each(['', '10/05/1990', '2001-02-30'])('sin fecha o con formato inválido (%j)', (texto) => {
    expect(problemaFechaNacimiento(texto, AHORA)).toBe(MENSAJES_VALIDACION.fechaNacimiento);
  });

  it.each(['2027-01-01', '1900-01-01'])('fecha futura o de más de 120 años (%s)', (texto) => {
    expect(problemaFechaNacimiento(texto, AHORA)).toBe(MENSAJES_VALIDACION.fechaNacimientoInvalida);
  });

  it('desdeFechaEscrita convierte dd/mm/aaaa a AAAA-MM-DD y deja igual lo incompleto', () => {
    expect(desdeFechaEscrita('10/05/1990')).toBe('1990-05-10');
    expect(desdeFechaEscrita(' 01/12/2000 ')).toBe('2000-12-01');
    expect(desdeFechaEscrita('10/05/aaaa')).toBe('10/05/aaaa');
    expect(problemaFechaNacimiento(desdeFechaEscrita('10/05/aaaa'), AHORA)).toBe(
      MENSAJES_VALIDACION.fechaNacimiento,
    );
  });

  it('aFechaIso usa el día del calendario local', () => {
    expect(aFechaIso(new Date(1990, 4, 10))).toBe('1990-05-10');
  });
});

describe('D-71: editar mis datos', () => {
  it('acepta nombre y celular válidos', () => {
    expect(validarMisDatos({ nombre: 'Ana Pérez', telefono: '098 765 4321' })).toEqual({});
  });

  it('lista los dos errores con los mensajes del contrato', () => {
    expect(validarMisDatos({ nombre: 'A', telefono: '052123456' })).toEqual({
      nombre: MENSAJES_VALIDACION.nombre,
      telefono: MENSAJES_VALIDACION.telefono,
    });
  });
});

describe('Validaciones de recuperación y cambio de clave (RF-USU-05, D-39)', () => {
  it('el código de recuperación tiene exactamente 6 dígitos (ignora espacios)', () => {
    expect(esCodigoRecuperacionValido('482913')).toBe(true);
    expect(esCodigoRecuperacionValido('000000')).toBe(true);
    expect(esCodigoRecuperacionValido(' 482 913 ')).toBe(true);
    expect(esCodigoRecuperacionValido('48291')).toBe(false);
    expect(esCodigoRecuperacionValido('4829134')).toBe(false);
    expect(esCodigoRecuperacionValido('48291a')).toBe(false);
    expect(esCodigoRecuperacionValido('')).toBe(false);
  });

  it('recuperación: mismas reglas de la clave que el registro (D-22)', () => {
    expect(
      validarRecuperacion({
        correo: 'maria@correo.com',
        codigo: '482913',
        claveNueva: 'NuevaClave2026',
        confirmacionClave: 'NuevaClave2026',
      }),
    ).toEqual({});
    expect(
      validarRecuperacion({
        correo: 'maria@correo.com',
        codigo: '482913',
        claveNueva: 'ñ'.repeat(37) + '1',
        confirmacionClave: 'ñ'.repeat(37) + '1',
      }),
    ).toEqual({ claveNueva: MENSAJES_VALIDACION.clave });
  });

  it('cambio: la clave nueva debe ser distinta de la actual', () => {
    expect(
      validarCambioClave({
        claveActual: 'Catalogo2026',
        claveNueva: 'Catalogo2026',
        confirmacionClave: 'Catalogo2026',
      }),
    ).toEqual({ claveNueva: MENSAJES_VALIDACION.claveNuevaIgual });
    expect(
      validarCambioClave({
        claveActual: 'Catalogo2026',
        claveNueva: 'NuevaClave2026',
        confirmacionClave: 'NuevaClave2026',
      }),
    ).toEqual({});
  });
});
describe('D-83, D-85: completar el registro con Google', () => {
  const ahora = new Date('2026-12-05T12:00:00-05:00');
  const validos = {
    nombre: 'Ana Google',
    telefono: '0997654321',
    fechaNacimiento: '1995-04-10',
    declaraMayorEdad: true,
    aceptaPrivacidad: true,
  };

  it('no devuelve errores con datos válidos', () => {
    expect(validarCompletarGoogle(validos, ahora)).toEqual({});
  });

  it('devuelve juntos todos los errores, con los mensajes de la API', () => {
    expect(
      validarCompletarGoogle(
        {
          nombre: 'A',
          telefono: '022345678',
          fechaNacimiento: '2015-01-01',
          declaraMayorEdad: false,
          aceptaPrivacidad: false,
        },
        ahora,
      ),
    ).toEqual({
      nombre: MENSAJES_VALIDACION.nombre,
      telefono: MENSAJES_VALIDACION.telefono,
      fechaNacimiento: problemaFechaNacimiento('2015-01-01', ahora),
      declaraMayorEdad: MENSAJES_VALIDACION.declaraMayorEdad,
      aceptaPrivacidad: MENSAJES_VALIDACION.aceptaPrivacidad,
    });
  });

  it('la declaración no reemplaza la fecha: un menor de edad no pasa aunque la marque', () => {
    const errores = validarCompletarGoogle({ ...validos, fechaNacimiento: '2010-06-01' }, ahora);
    expect(Object.keys(errores)).toEqual(['fechaNacimiento']);
  });
});
