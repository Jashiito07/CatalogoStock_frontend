import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../../dominio/errores';
import { SESION_DE_PRUEBA } from '../../pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../pruebas/dobles';
import { GestorSesion } from '../gestor-sesion';
import { ActualizarMisDatos } from './actualizar-mis-datos.caso-uso';

async function preparar(conectado = true) {
  const api = crearApiFalsa();
  const gestor = new GestorSesion(api, new AlmacenSesionEnMemoria(SESION_DE_PRUEBA));
  await gestor.restaurar();
  return { api, gestor, caso: new ActualizarMisDatos(api, gestor, new ConectividadFalsa(conectado)) };
}

describe('ActualizarMisDatos (D-71)', () => {
  it('envía nombre y celular normalizados y guarda el usuario devuelto en la sesión', async () => {
    const { api, gestor, caso } = await preparar();
    const actualizado = { ...SESION_DE_PRUEBA.usuario, nombre: 'Ana Pérez', telefono: '+593987654321' };
    api.actualizarMisDatos.mockResolvedValue(actualizado);

    const resultado = await caso.ejecutar({ nombre: '  Ana Pérez ', telefono: '098 765 4321' });

    expect(api.actualizarMisDatos).toHaveBeenCalledWith({
      nombre: 'Ana Pérez',
      telefono: '+593987654321',
    });
    expect(resultado).toEqual(actualizado);
    expect(gestor.actual()?.usuario.nombre).toBe('Ana Pérez');
  });

  it('con datos inválidos no llama a la API y devuelve los errores por campo', async () => {
    const { api, caso } = await preparar();

    await expect(caso.ejecutar({ nombre: 'A', telefono: '052123456' })).rejects.toBeInstanceOf(
      ErrorDatosFormulario,
    );
    expect(api.actualizarMisDatos).not.toHaveBeenCalled();
  });

  it('sin conexión → ErrorSinConexion', async () => {
    const { api, caso } = await preparar(false);

    await expect(caso.ejecutar({ nombre: 'Ana', telefono: '0987654321' })).rejects.toBeInstanceOf(
      ErrorSinConexion,
    );
    expect(api.actualizarMisDatos).not.toHaveBeenCalled();
  });
});
