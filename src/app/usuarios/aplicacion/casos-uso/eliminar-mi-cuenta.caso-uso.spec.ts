import { ErrorApi, ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../../dominio/errores';
import { SESION_DE_PRUEBA } from '../../pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../pruebas/dobles';
import { GestorSesion } from '../gestor-sesion';
import { EliminarMiCuenta } from './eliminar-mi-cuenta.caso-uso';

async function preparar(conectado = true) {
  const api = crearApiFalsa();
  const gestor = new GestorSesion(api, new AlmacenSesionEnMemoria(SESION_DE_PRUEBA));
  await gestor.restaurar();
  return { api, gestor, caso: new EliminarMiCuenta(api, gestor, new ConectividadFalsa(conectado)) };
}

describe('EliminarMiCuenta (RF-USU-06, PA-21)', () => {
  it('con la clave correcta elimina la cuenta en la API y borra la sesión del dispositivo', async () => {
    const { api, gestor, caso } = await preparar();

    await caso.ejecutar('Catalogo2026');

    expect(api.eliminarMiCuenta).toHaveBeenCalledWith('Catalogo2026');
    expect(gestor.actual()).toBeNull();
  });

  it('sin clave no llama a la API', async () => {
    const { api, caso } = await preparar();

    await expect(caso.ejecutar('')).rejects.toBeInstanceOf(ErrorDatosFormulario);
    expect(api.eliminarMiCuenta).not.toHaveBeenCalled();
  });

  it('sin conexión no elimina nada y conserva la sesión', async () => {
    const { api, gestor, caso } = await preparar(false);

    await expect(caso.ejecutar('Catalogo2026')).rejects.toBeInstanceOf(ErrorSinConexion);
    expect(api.eliminarMiCuenta).not.toHaveBeenCalled();
    expect(gestor.actual()).not.toBeNull();
  });

  it('con la clave incorrecta (422) conserva la sesión', async () => {
    const { api, gestor, caso } = await preparar();
    api.eliminarMiCuenta.mockRejectedValue(new ErrorApi(422, 'CLAVE_ACTUAL_INCORRECTA', 'x'));

    await expect(caso.ejecutar('Mala2026')).rejects.toMatchObject({ codigo: 'CLAVE_ACTUAL_INCORRECTA' });
    expect(gestor.actual()).not.toBeNull();
  });

  it('D-178: envía el código al correo de la sesión y, con él, elimina la cuenta sin clave', async () => {
    const { api, gestor, caso } = await preparar();
    const { correo } = SESION_DE_PRUEBA.usuario;

    await caso.solicitarCodigo();
    expect(api.solicitarCodigoEliminacion).toHaveBeenCalledWith(correo);
    expect(gestor.actual()).not.toBeNull();

    await caso.ejecutarConCodigo('482913');
    expect(api.eliminarCuentaConCodigo).toHaveBeenCalledWith(correo, '482913');
    expect(api.eliminarMiCuenta).not.toHaveBeenCalled();
    expect(gestor.actual()).toBeNull();
  });

  it('D-178: un código mal escrito no llama a la API; uno rechazado conserva la sesión', async () => {
    const { api, gestor, caso } = await preparar();

    await expect(caso.ejecutarConCodigo('12')).rejects.toBeInstanceOf(ErrorDatosFormulario);
    expect(api.eliminarCuentaConCodigo).not.toHaveBeenCalled();

    api.eliminarCuentaConCodigo.mockRejectedValue(new ErrorApi(422, 'CODIGO_INVALIDO', 'x'));
    await expect(caso.ejecutarConCodigo('000000')).rejects.toMatchObject({ codigo: 'CODIGO_INVALIDO' });
    expect(gestor.actual()).not.toBeNull();
  });
});
