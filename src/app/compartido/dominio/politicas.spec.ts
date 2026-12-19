import { urlsPoliticasDe } from './politicas';

describe('RF-USU-07: direcciones de las políticas', () => {
  it('se derivan del origen de la API, fuera de /api/v1', () => {
    expect(urlsPoliticasDe('http://192.168.1.3:3000/api/v1')).toEqual({
      privacidad: 'http://192.168.1.3:3000/politicas/privacidad',
      terminos: 'http://192.168.1.3:3000/politicas/terminos',
      eliminarCuenta: 'http://192.168.1.3:3000/politicas/eliminar-cuenta',
    });
    expect(urlsPoliticasDe('https://api.catalogostock.ec/api/v1').terminos).toBe(
      'https://api.catalogostock.ec/politicas/terminos',
    );
  });
});
