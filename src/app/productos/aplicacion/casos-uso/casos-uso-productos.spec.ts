import { ErrorApi, ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { ConectividadFalsa } from '../../../usuarios/pruebas/dobles';
import { SIN_FILTROS, TAMANIO_PAGINA } from '../../dominio/consulta';
import { TAMANIO_DESCARGA } from '../../dominio/catalogo-local';
import {
  AVON,
  CatalogoLocalEnMemoria,
  crearApiProductosFalsa,
  FotosLocalesEnMemoria,
  LBEL,
  MARCAS_DE_PRUEBA,
  pagina,
  producto,
  YANBAL,
} from '../../pruebas/datos-de-prueba';
import { ConsultarMarcas } from './consultar-marcas.caso-uso';
import { ConsultarProductos } from './consultar-productos.caso-uso';
import { conFuentesDeFotos } from './fuentes-fotos';
import { SincronizarCatalogo } from './sincronizar-catalogo.caso-uso';

const AHORA = new Date('2026-12-03T15:00:00Z');
const FOTO = 'http://api/api/v1/imagenes/0f0e0d0c-0b0a-4908-8706-050403020100.jpg';
const MINI = FOTO.replace('.jpg', '-m.jpg');

function preparar(conectado = true) {
  const api = crearApiProductosFalsa();
  const catalogo = new CatalogoLocalEnMemoria();
  const fotos = new FotosLocalesEnMemoria();
  const conectividad = new ConectividadFalsa(conectado);
  const sincronizar = new SincronizarCatalogo(api, catalogo, fotos, conectividad, () => AHORA);
  return { api, catalogo, fotos, conectividad, sincronizar };
}

describe('SincronizarCatalogo (F4: RF-SIN-05, RF-SIN-01, D-79, D-80)', () => {
  it('baja las marcas activas y todas las páginas de productos y reemplaza lo guardado', async () => {
    const c = preparar();
    const inactiva = { ...LBEL, activa: false };
    c.api.listarMarcas.mockResolvedValue([YANBAL, AVON, inactiva]);
    const pagina1 = Array.from({ length: TAMANIO_DESCARGA }, (_, i) => producto(`p${i}`, `P ${i}`, '1.00'));
    c.api.listarProductos
      .mockResolvedValueOnce(pagina(pagina1, 101, 1))
      .mockResolvedValueOnce(pagina([producto('p100', 'Último', '2.00')], 101, 2));

    const resultado = await c.sincronizar.ejecutar();

    expect(c.api.listarProductos).toHaveBeenNthCalledWith(1, { ...SIN_FILTROS, pagina: 1, tamanio: TAMANIO_DESCARGA });
    expect(c.api.listarProductos).toHaveBeenNthCalledWith(2, { ...SIN_FILTROS, pagina: 2, tamanio: TAMANIO_DESCARGA });
    expect(c.catalogo.guardado?.marcas.map((m) => m.id)).toEqual([YANBAL.id, AVON.id]);
    expect(c.catalogo.guardado?.productos).toHaveLength(101);
    expect(c.catalogo.guardado?.actualizadoEn).toBe(AHORA.toISOString());
    expect(resultado).toEqual({ productos: 101, actualizadoEn: AHORA.toISOString(), fotosFallidas: 0 });
  });

  it('D-80: guarda las miniaturas, no las grandes, y borra las fotos que ya no se usan', async () => {
    const c = preparar();
    c.fotos.guardadas.add('http://api/vieja-m.jpg');
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '1.00', { urlImagen: FOTO })]));

    await c.sincronizar.ejecutar();

    expect([...c.fotos.guardadas]).toEqual([MINI]);
    expect(c.fotos.conservadas).toEqual([MINI, FOTO]);
  });

  it('una miniatura que falla no detiene la descarga: se cuenta para reintentar', async () => {
    const c = preparar();
    c.fotos.fallan.add(MINI);
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '1.00', { urlImagen: FOTO })]));

    const resultado = await c.sincronizar.ejecutar();

    expect(resultado.fotosFallidas).toBe(1);
    expect(c.catalogo.guardado?.productos).toHaveLength(1);
  });

  it('en el navegador no guarda fotos', async () => {
    const c = preparar();
    c.fotos.guardaEnDispositivo = false;
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '1.00', { urlImagen: FOTO })]));
    await c.sincronizar.ejecutar();
    expect(c.fotos.guardadas.size).toBe(0);
    expect(c.fotos.conservadas).toBeNull();
  });

  it('sin conexión falla con ErrorSinConexion y no toca lo guardado', async () => {
    const c = preparar(false);
    await expect(c.sincronizar.ejecutar()).rejects.toBeInstanceOf(ErrorSinConexion);
    expect(c.catalogo.reemplazos).toBe(0);
  });

  it('si el servidor falla a mitad, se conserva el catálogo anterior', async () => {
    const c = preparar();
    await c.sincronizar.ejecutar();
    const anterior = c.catalogo.guardado;
    c.api.listarProductos.mockRejectedValueOnce(new ErrorApi(500, 'ERROR_INTERNO', 'x'));
    await expect(c.sincronizar.ejecutar()).rejects.toBeInstanceOf(ErrorApi);
    expect(c.catalogo.guardado).toBe(anterior);
  });

  it('dos llamadas a la vez comparten una sola descarga', async () => {
    const c = preparar();
    await Promise.all([c.sincronizar.ejecutar(), c.sincronizar.ejecutar()]);
    expect(c.api.listarMarcas).toHaveBeenCalledTimes(1);
    expect(c.sincronizar.descargando).toBe(false);
  });

  it('«Descargar todas las fotos» baja solo las grandes que faltan', async () => {
    const c = preparar();
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '1.00', { urlImagen: FOTO })]));
    await c.sincronizar.ejecutar();
    expect(await c.sincronizar.fotosGrandesPendientes()).toEqual([FOTO]);

    const avances: number[] = [];
    const fallidas = await c.sincronizar.descargarFotosGrandes((hechas) => avances.push(hechas));

    expect(fallidas).toBe(0);
    expect(avances).toEqual([1]);
    expect(await c.sincronizar.fotosGrandesPendientes()).toEqual([]);
  });
});

describe('ConsultarProductos (F4: RF-CAT-01 a RF-CAT-03, CA-10, CA-11)', () => {
  it('la primera vez descarga el catálogo y luego lee del dispositivo', async () => {
    const c = preparar();
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '12.50')]));
    const caso = new ConsultarProductos(c.catalogo, c.fotos, c.sincronizar, c.conectividad);

    const resultado = await caso.ejecutar(SIN_FILTROS);
    await caso.ejecutar(SIN_FILTROS);

    expect(resultado.elementos.map((p) => p.id)).toEqual(['p1']);
    expect(resultado.tamanio).toBe(TAMANIO_PAGINA);
    expect(c.api.listarMarcas).toHaveBeenCalledTimes(1);
  });

  it('CA-10: sin conexión lee lo descargado, con la marca y el precio exactos', async () => {
    const c = preparar();
    c.api.listarProductos.mockResolvedValue(pagina([producto('p1', 'Crema', '12.50')]));
    await c.sincronizar.ejecutar();
    c.conectividad.conectado = false;

    const resultado = await new ConsultarProductos(c.catalogo, c.fotos, c.sincronizar, c.conectividad).ejecutar(
      SIN_FILTROS,
    );

    expect(resultado.elementos[0]?.precio.aTexto()).toBe('12.50');
    expect(resultado.elementos[0]?.marca.id).toBe(YANBAL.id);
  });

  it('sin conexión y sin nada descargado avisa con ErrorSinConexion', async () => {
    const c = preparar(false);
    await expect(
      new ConsultarProductos(c.catalogo, c.fotos, c.sincronizar, c.conectividad).ejecutar(SIN_FILTROS),
    ).rejects.toBeInstanceOf(ErrorSinConexion);
  });

  it('CA-11: filtra por marca y busca sin tildes ni mayúsculas en el dispositivo', async () => {
    const c = preparar();
    c.api.listarProductos.mockResolvedValue(
      pagina([
        producto('p1', 'Crema Ésika', '1.00'),
        producto('p2', 'Labial', '1.00', { marca: AVON }),
        producto('p3', 'Perfume', '1.00'),
      ]),
    );
    await c.sincronizar.ejecutar();
    const caso = new ConsultarProductos(c.catalogo, c.fotos, c.sincronizar, c.conectividad);

    expect((await caso.ejecutar({ ...SIN_FILTROS, busqueda: '  CREMA esika ' })).elementos.map((p) => p.id)).toEqual([
      'p1',
    ]);
    expect((await caso.ejecutar({ ...SIN_FILTROS, marcaId: AVON.id })).elementos.map((p) => p.id)).toEqual(['p2']);
    expect((await caso.ejecutar({ ...SIN_FILTROS, busqueda: 'nada' })).total).toBe(0);
  });
});

describe('conFuentesDeFotos (D-80)', () => {
  const crema = producto('p1', 'Crema', '1.00', { urlImagen: FOTO });

  it('usa la copia del dispositivo cuando existe', async () => {
    const fotos = new FotosLocalesEnMemoria();
    fotos.guardadas.add(MINI);
    fotos.guardadas.add(FOTO);
    const [conFuentes] = await conFuentesDeFotos([crema], fotos, false);
    expect(conFuentes?.imagenes[0]).toMatchObject({ srcMiniatura: `local:${MINI}`, srcDetalle: `local:${FOTO}` });
  });

  it('en línea y sin copia usa el servidor; sin conexión, el detalle usa la miniatura', async () => {
    const fotos = new FotosLocalesEnMemoria();
    fotos.guardadas.add(MINI);
    const [enLinea] = await conFuentesDeFotos([crema], fotos, true);
    expect(enLinea?.imagenes[0]?.srcDetalle).toBe(FOTO);
    const [sinConexion] = await conFuentesDeFotos([crema], fotos, false);
    expect(sinConexion?.imagenes[0]?.srcDetalle).toBe(`local:${MINI}`);
  });
});

describe('ConsultarMarcas (RF-CAT-02, RF-CAT-05)', () => {
  it('lee las marcas guardadas; la primera vez descarga el catálogo', async () => {
    const c = preparar();
    const caso = new ConsultarMarcas(c.catalogo, c.sincronizar, c.conectividad);
    expect((await caso.ejecutar()).map((m) => m.id)).toEqual(MARCAS_DE_PRUEBA.map((m) => m.id));
    c.conectividad.conectado = false;
    expect(await caso.ejecutar()).toHaveLength(MARCAS_DE_PRUEBA.length);
    expect(c.api.listarMarcas).toHaveBeenCalledTimes(1);
  });

  it('sin conexión y sin nada guardado lanza ErrorSinConexion', async () => {
    const c = preparar(false);
    await expect(new ConsultarMarcas(c.catalogo, c.sincronizar, c.conectividad).ejecutar()).rejects.toBeInstanceOf(
      ErrorSinConexion,
    );
  });
});
