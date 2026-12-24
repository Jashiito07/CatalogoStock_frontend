import { ErrorApi, ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario, ErrorGoogleCancelado } from '../../dominio/errores';
import { DatosCompletarGoogle } from '../../dominio/validaciones-usuario';
import { SESION_CORREO_VERIFICADO, SESION_DE_PRUEBA } from '../../pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../pruebas/dobles';
import { GestorSesion } from '../gestor-sesion';
import { ProveedorGoogle } from '../puertos/proveedor-google.puerto';
import { IngresarConGoogle, RegistroGooglePendiente } from './ingresar-con-google.caso-uso';

class ProveedorGoogleFalso implements ProveedorGoogle {
  llamadas = 0;
  readonly vuelveDeGoogle = false;
  constructor(
    public disponible = true,
    public resultado: string | Error = 'token-google',
  ) {}

  async obtenerIdToken(): Promise<string> {
    this.llamadas += 1;
    if (this.resultado instanceof Error) throw this.resultado;
    return this.resultado;
  }
}

const PENDIENTE: RegistroGooglePendiente = {
  idToken: 'token-google',
  nombre: 'Ana Google',
  correo: 'ana.google@gmail.com',
};

const DATOS: DatosCompletarGoogle = {
  nombre: '  Ana Google ',
  telefono: '099 765 4321',
  fechaNacimiento: '1995-04-10',
  declaraMayorEdad: true,
  aceptaPrivacidad: true,
};

function preparar(conectado = true, proveedor = new ProveedorGoogleFalso()) {
  const api = crearApiFalsa();
  api.ingresarConGoogle.mockResolvedValue(SESION_CORREO_VERIFICADO);
  const almacen = new AlmacenSesionEnMemoria();
  const caso = new IngresarConGoogle(
    proveedor,
    api,
    new GestorSesion(api, almacen),
    new ConectividadFalsa(conectado),
  );
  return { api, almacen, caso, proveedor };
}

describe('IngresarConGoogle (D-83, D-85; contrato google-y-verificacion)', () => {
  it('disponible refleja al proveedor (solo Android con el ID de cliente)', () => {
    expect(preparar(true, new ProveedorGoogleFalso(false)).caso.disponible).toBe(false);
    expect(preparar().caso.disponible).toBe(true);
  });

  it('cuenta existente: envía solo el idToken, guarda la sesión y entra', async () => {
    const { api, almacen, caso } = preparar();

    const resultado = await caso.ejecutar();

    expect(api.ingresarConGoogle).toHaveBeenCalledWith({ idToken: 'token-google' });
    expect(resultado).toEqual({ tipo: 'sesion', sesion: SESION_CORREO_VERIFICADO });
    expect(almacen.guardada).toEqual(SESION_CORREO_VERIFICADO);
  });

  it('D-183: 409 CUENTA_CON_CLAVE_PROPIA devuelve el correo para pedir la clave', async () => {
    const { api, caso } = preparar();
    api.ingresarConGoogle.mockRejectedValue(
      new ErrorApi(409, 'CUENTA_CON_CLAVE_PROPIA', 'x', { correo: 'ana.google@gmail.com' }),
    );
    await expect(caso.ejecutar()).resolves.toEqual({ tipo: 'clavePropia', correo: 'ana.google@gmail.com' });
  });

  it('cuenta nueva: 422 REGISTRO_INCOMPLETO pide completar con el nombre y el correo de Google', async () => {
    const { api, almacen, caso } = preparar();
    api.ingresarConGoogle.mockRejectedValue(
      new ErrorApi(422, 'REGISTRO_INCOMPLETO', 'x', { nombre: 'Ana Google', correo: 'ana.google@gmail.com' }),
    );

    expect(await caso.ejecutar()).toEqual({ tipo: 'completar', pendiente: PENDIENTE });
    expect(almacen.guardada).toBeNull();
  });

  it('sin conexión no abre Google', async () => {
    const { caso, proveedor } = preparar(false);

    await expect(caso.ejecutar()).rejects.toBeInstanceOf(ErrorSinConexion);
    expect(proveedor.llamadas).toBe(0);
  });

  it('si la persona cierra Google, no llama al servidor', async () => {
    const { api, caso } = preparar(true, new ProveedorGoogleFalso(true, new ErrorGoogleCancelado()));

    await expect(caso.ejecutar()).rejects.toBeInstanceOf(ErrorGoogleCancelado);
    expect(api.ingresarConGoogle).not.toHaveBeenCalled();
  });

  it('D-01: una sesión que no es de Cliente no se guarda', async () => {
    const { api, almacen, caso } = preparar();
    api.ingresarConGoogle.mockResolvedValue({
      ...SESION_DE_PRUEBA,
      usuario: { ...SESION_DE_PRUEBA.usuario, rol: 'VENDEDOR' },
    });

    await expect(caso.ejecutar()).rejects.toMatchObject({ codigo: 'NO_AUTORIZADO' });
    expect(almacen.guardada).toBeNull();
  });

  it('los errores del servidor (TOKEN_GOOGLE_INVALIDO, CUENTA_DESACTIVADA) se propagan', async () => {
    const { api, caso } = preparar();
    api.ingresarConGoogle.mockRejectedValue(new ErrorApi(401, 'TOKEN_GOOGLE_INVALIDO', 'x'));
    await expect(caso.ejecutar()).rejects.toMatchObject({ codigo: 'TOKEN_GOOGLE_INVALIDO' });
  });

  describe('completar el registro', () => {
    it('envía los datos normalizados, la declaración (D-85) y la versión del aviso', async () => {
      const { api, almacen, caso } = preparar();

      const sesion = await caso.completar(PENDIENTE, DATOS, '2026-12-2');

      expect(api.ingresarConGoogle).toHaveBeenCalledWith({
        idToken: 'token-google',
        nombre: 'Ana Google',
        telefono: '+593997654321',
        fechaNacimiento: '1995-04-10',
        declaraMayorEdad: true,
        aceptaPrivacidad: true,
        versionPrivacidad: '2026-12-2',
      });
      expect(sesion).toEqual(SESION_CORREO_VERIFICADO);
      expect(almacen.guardada).toEqual(SESION_CORREO_VERIFICADO);
    });

    it('valida antes de enviar: sin declaración, menor de edad o celular inválido no llama al servidor', async () => {
      const { api, caso } = preparar();

      const intento = caso.completar(
        PENDIENTE,
        { ...DATOS, telefono: '022345678', fechaNacimiento: '2015-01-01', declaraMayorEdad: false },
        '2026-12-2',
      );

      await expect(intento).rejects.toBeInstanceOf(ErrorDatosFormulario);
      await intento.catch((error: ErrorDatosFormulario) => {
        expect(Object.keys(error.errores).sort()).toEqual(
          ['declaraMayorEdad', 'fechaNacimiento', 'telefono'].sort(),
        );
      });
      expect(api.ingresarConGoogle).not.toHaveBeenCalled();
    });

    it('sin conexión no envía', async () => {
      const { api, caso } = preparar(false);

      await expect(caso.completar(PENDIENTE, DATOS, '2026-12-2')).rejects.toBeInstanceOf(ErrorSinConexion);
      expect(api.ingresarConGoogle).not.toHaveBeenCalled();
    });

    it('si el servidor vuelve a responder REGISTRO_INCOMPLETO, falla con ese código', async () => {
      const { api, caso } = preparar();
      api.ingresarConGoogle.mockRejectedValue(new ErrorApi(422, 'REGISTRO_INCOMPLETO', 'x', {}));

      await expect(caso.completar(PENDIENTE, DATOS, '2026-12-2')).rejects.toMatchObject({
        codigo: 'REGISTRO_INCOMPLETO',
      });
    });
  });
});
