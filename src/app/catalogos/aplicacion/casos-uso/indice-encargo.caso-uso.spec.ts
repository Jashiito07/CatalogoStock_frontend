import { ConectividadFalsa } from '../../../usuarios/pruebas/dobles';
import {
  CAMPANIA_LEONISA,
  CAMPANIA_YANBAL,
  catalogo,
  CODIGOS_YANBAL,
  codigoRemoto,
  codigosYanbalLocales,
  crearApiCatalogosFalsa,
  ID_ARCHIVADO,
  ID_LEONISA,
  ID_YANBAL,
  IndiceEncargoEnMemoria,
} from '../../pruebas/datos-de-prueba';
import { IndiceEncargo } from './indice-encargo.caso-uso';

describe('IndiceEncargo (F5b: D-91, D-111)', () => {
  const ahora = () => new Date('2026-12-06T12:00:00.000Z');

  it('con conexión descarga el índice de los catálogos vigentes y reemplaza el guardado', async () => {
    const local = new IndiceEncargoEnMemoria();
    const archivado = catalogo(ID_ARCHIVADO, 'Campaña 11', { estado: 'ARCHIVADO' });
    const api = crearApiCatalogosFalsa([CAMPANIA_YANBAL, CAMPANIA_LEONISA, archivado], {
      [ID_YANBAL]: CODIGOS_YANBAL,
      [ID_LEONISA]: [codigoRemoto('05108', 'Panty boxer corto · Blanco · Talla M', '16.99')],
    });
    const indice = new IndiceEncargo(api, local, new ConectividadFalsa(true), ahora);

    expect(await indice.actualizar()).toBe(CODIGOS_YANBAL.length + 1);
    expect(api.listarCodigos).not.toHaveBeenCalledWith(ID_ARCHIVADO);
    expect(await indice.marcas()).toEqual([
      { id: 'm-yanbal', nombre: 'Yanbal' },
      { id: 'm-leonisa', nombre: 'Leonisa' },
    ]);
    expect(await indice.actualizadoEn()).toBe('2026-12-06T12:00:00.000Z');
  });

  it('sin conexión no descarga y usa lo guardado; si una descarga falla, se queda el índice anterior', async () => {
    const local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    const api = crearApiCatalogosFalsa([CAMPANIA_YANBAL]);

    expect(await new IndiceEncargo(api, local, new ConectividadFalsa(false)).actualizar()).toBeNull();
    expect(api.listar).not.toHaveBeenCalled();

    api.listarCodigos.mockRejectedValueOnce(new Error('red'));
    await expect(new IndiceEncargo(api, local, new ConectividadFalsa(true)).actualizar()).rejects.toThrow('red');
    expect(local.codigos).toHaveLength(CODIGOS_YANBAL.length);
  });

  it('D-119: dice en qué página de la revista está un código del catálogo', async () => {
    const local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    const indice = new IndiceEncargo(crearApiCatalogosFalsa(), local, new ConectividadFalsa(false));
    expect(await indice.paginaDeCodigo(ID_YANBAL, ' 2037 ')).toBe(127);
    expect(await indice.paginaDeCodigo(ID_LEONISA, '2037')).toBeNull();
    expect(await indice.paginaDeCodigo(ID_YANBAL, '99999')).toBeNull();
    expect(await indice.paginaDeCodigo(ID_YANBAL, '!!')).toBeNull();
  });

  it('busca el código normalizado en la marca; no confunde marcas ni acepta símbolos', async () => {
    const local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    const indice = new IndiceEncargo(crearApiCatalogosFalsa(), local, new ConectividadFalsa(false));

    const encontrado = await indice.buscar('m-yanbal', ' 20 37 ');
    expect(encontrado.tipo === 'encontrado' && encontrado.codigo.nombre).toBe('Ohm Now Parfum');
    expect(encontrado.tipo === 'encontrado' && encontrado.otraParte).toEqual([]);
    expect(await indice.buscar('m-leonisa', '2037')).toEqual({ tipo: 'no-encontrado', codigo: '2037' });
    expect(await indice.buscar('m-yanbal', 'CÓD. 2037')).toEqual({ tipo: 'invalido' });
  });

  it('D-111: un SET de combinación trae las opciones de la otra parte y solo acepta una de ellas', async () => {
    const local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    const indice = new IndiceEncargo(crearApiCatalogosFalsa(), local, new ConectividadFalsa(false));

    const rimel = await indice.buscar('m-yanbal', '4683');
    if (rimel.tipo !== 'encontrado') throw new Error('no encontrado');
    expect(rimel.otraParte.map((c) => c.codigo)).toEqual(['5104']);

    expect(await indice.buscarOtraParte(rimel.codigo, '5013')).toEqual({ tipo: 'no-es-del-set', codigo: '5013' });
    expect(await indice.buscarOtraParte(rimel.codigo, '2037')).toEqual({ tipo: 'no-es-del-set', codigo: '2037' });
    const delineador = await indice.buscarOtraParte(rimel.codigo, '5104');
    expect(delineador.tipo === 'encontrado' && delineador.codigo.nombre).toBe('Delineador Tattoo');
  });
});
