import { TestBed } from '@angular/core/testing';
import { Mocked } from 'vitest';

import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { GestionCatalogos } from '../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { ApiCatalogos } from '../aplicacion/puertos/api-catalogos.puerto';
import { ArchivosCatalogo, OyenteProgreso } from '../aplicacion/puertos/archivos-catalogo.puerto';
import {
  CAMPANIA_LEONISA,
  CAMPANIA_YANBAL,
  catalogo,
  crearApiCatalogosFalsa,
  crearArchivosFalsos,
  descargado,
  ID_ARCHIVADO,
  ID_YANBAL,
  indicePaginas,
  RepositorioCatalogosEnMemoria,
  revistaDescargada,
} from '../pruebas/datos-de-prueba';
import { EstadoCatalogos } from './estado-catalogos';

const AHORA = new Date('2026-12-01T15:30:00.000Z');

describe('EstadoCatalogos (P-033, D-65)', () => {
  let api: Mocked<ApiCatalogos>;
  let repositorio: RepositorioCatalogosEnMemoria;
  let archivos: Mocked<ArchivosCatalogo>;
  let conectividad: ConectividadFalsa;

  function crear(): EstadoCatalogos {
    TestBed.configureTestingModule({
      providers: [
        EstadoCatalogos,
        {
          provide: GestionCatalogos,
          useFactory: () =>
            new GestionCatalogos(api, repositorio, archivos, conectividad, () => AHORA),
        },
      ],
    });
    return TestBed.inject(EstadoCatalogos);
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    repositorio = new RepositorioCatalogosEnMemoria();
    archivos = crearArchivosFalsos();
    conectividad = new ConectividadFalsa(true);
  });

  it('en línea: lista los vigentes del servidor marcando los descargados', async () => {
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_LEONISA)]);
    const estado = crear();

    await estado.cargar();

    expect(estado.carga()).toBe('listo');
    expect(estado.origen()).toBe('servidor');
    expect(estado.fallo()).toBeNull();
    expect(estado.elementos().map((e) => [e.nombre, e.rutaLocal !== null])).toEqual([
      ['Campaña 12 · 2026', false],
      ['Campaña 13 · 2026', true],
    ]);
  });

  it('sin conexión: solo los descargados de SQLite, con aviso y sin llamar al servidor', async () => {
    conectividad.conectado = false;
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL)]);
    const estado = crear();

    await estado.cargar();

    expect(api.listar).not.toHaveBeenCalled();
    expect(estado.soloDescargados()).toBe(true);
    expect(estado.fallo()).toBe('sinConexion');
    expect(estado.elementos()).toHaveLength(1);
    expect(estado.elementos()[0]?.urlArchivo).toBeNull();
  });

  it('si el servidor no responde se usan los descargados (sinConexion) y otro error se informa', async () => {
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL)]);
    api.listar.mockRejectedValueOnce(new ErrorSinConexion());
    const estado = crear();

    await estado.cargar();
    expect(estado.fallo()).toBe('sinConexion');
    expect(estado.elementos()).toHaveLength(1);

    api.listar.mockRejectedValueOnce(new ErrorApi(500, 'ERROR_INTERNO', 'x'));
    await estado.cargar();
    expect(estado.fallo()).toBe('error');
    expect(estado.elementos()).toHaveLength(1);
  });

  it('limpieza: borra archivo y ficha de los catálogos archivados o eliminados', async () => {
    const retirado = descargado(catalogo(ID_ARCHIVADO, 'Campaña 11 · 2026'));
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL), retirado]);
    const estado = crear();

    await estado.cargar();

    expect(archivos.borrar).toHaveBeenCalledExactlyOnceWith(retirado.rutaLocal);
    expect([...repositorio.filas.keys()]).toEqual([CAMPANIA_YANBAL.id]);
    expect(estado.elementos().map((e) => e.id)).not.toContain(ID_ARCHIVADO);
  });

  it('sin conexión no borra nada aunque el servidor no lo liste', async () => {
    conectividad.conectado = false;
    const retirado = descargado(catalogo(ID_ARCHIVADO, 'Campaña 11 · 2026'));
    repositorio = new RepositorioCatalogosEnMemoria([retirado]);
    const estado = crear();

    await estado.cargar();

    expect(archivos.borrar).not.toHaveBeenCalled();
    expect(repositorio.filas.has(ID_ARCHIVADO)).toBe(true);
  });

  it('progreso: informa el avance durante la descarga y guarda la ficha al terminar', async () => {
    let avanzar: OyenteProgreso = () => undefined;
    let terminar: (ruta: string) => void = () => undefined;
    archivos.descargar.mockImplementation(
      (_id, _url, alProgresar) =>
        new Promise<string>((resolver) => {
          avanzar = alProgresar;
          terminar = resolver;
        }),
    );
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');

    const descarga = estado.descargar(yanbal);
    await new Promise((resolver) => setTimeout(resolver, 0));
    expect(archivos.descargar).toHaveBeenCalledTimes(1);
    expect(estado.descargando(yanbal.id)).toBe(true);
    expect(estado.porcentaje(yanbal.id)).toBe(0);

    avanzar(0.42);
    expect(estado.porcentaje(yanbal.id)).toBe(42);
    avanzar(null);
    expect(estado.porcentaje(yanbal.id)).toBeNull();

    terminar(`catalogos/${yanbal.id}.pdf`);
    await descarga;

    expect(estado.descargando(yanbal.id)).toBe(false);
    expect(estado.elementos()[0]?.rutaLocal).toBe(`catalogos/${yanbal.id}.pdf`);
    expect(archivos.descargar).toHaveBeenCalledWith(
      yanbal.id,
      CAMPANIA_YANBAL.urlArchivo,
      expect.any(Function),
    );
    expect(repositorio.filas.get(yanbal.id)).toMatchObject({
      nombre: 'Campaña 12 · 2026',
      marca: { nombre: 'Yanbal', color: '#FC5823', textoSobreColor: '#1E293B' },
      tamanioBytes: CAMPANIA_YANBAL.tamanioBytes,
      rutaLocal: `catalogos/${yanbal.id}.pdf`,
      descargadoEn: AHORA.toISOString(),
    });
  });

  it('una descarga fallida no deja la barra ni la ficha', async () => {
    archivos.descargar.mockRejectedValueOnce(new Error('Error downloading file'));
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');

    await expect(estado.descargar(yanbal)).rejects.toThrow('Error downloading file');

    expect(estado.descargando(yanbal.id)).toBe(false);
    expect(repositorio.filas.size).toBe(0);
    expect(estado.elementos()[0]?.rutaLocal).toBeNull();
  });

  it('si no se puede guardar la ficha, borra el PDF recién descargado', async () => {
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');
    repositorio.guardar = async () => {
      throw new Error('almacenamiento lleno');
    };

    await expect(estado.descargar(yanbal)).rejects.toThrow('almacenamiento lleno');
    expect(archivos.borrar).toHaveBeenCalledWith(`catalogos/${yanbal.id}.pdf`);
  });

  it('descargar sin conexión falla con ErrorSinConexion y no toca archivos', async () => {
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');
    conectividad.conectado = false;

    await expect(estado.descargar(yanbal)).rejects.toBeInstanceOf(ErrorSinConexion);
    expect(archivos.descargar).not.toHaveBeenCalled();
  });

  it('en el navegador abre el PDF en una pestaña nueva y no guarda nada', async () => {
    archivos = crearArchivosFalsos(false);
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');

    await estado.descargar(yanbal);

    expect(estado.guardaEnDispositivo).toBe(false);
    expect(archivos.abrirEnLinea).toHaveBeenCalledWith(CAMPANIA_YANBAL.urlArchivo, expect.any(Function));
    expect(archivos.descargar).not.toHaveBeenCalled();
    expect(repositorio.filas.size).toBe(0);
  });

  it('abrir usa la ruta local y quitar borra archivo y ficha', async () => {
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL)]);
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');

    await estado.abrir(yanbal);
    expect(archivos.abrir).toHaveBeenCalledWith(`catalogos/${yanbal.id}.pdf`);

    await estado.quitar(yanbal);
    expect(archivos.borrar).toHaveBeenCalledWith(`catalogos/${yanbal.id}.pdf`);
    expect(repositorio.filas.size).toBe(0);
    // En línea la tarjeta sigue, lista para descargar otra vez.
    expect(estado.elementos()[0]).toMatchObject({ id: yanbal.id, rutaLocal: null });
  });

  it('sin conexión, quitar saca la tarjeta de la lista', async () => {
    conectividad.conectado = false;
    repositorio = new RepositorioCatalogosEnMemoria([descargado(CAMPANIA_YANBAL)]);
    const estado = crear();
    await estado.cargar();
    const [yanbal] = estado.elementos();
    if (!yanbal) throw new Error('Falta el catálogo');

    await estado.quitar(yanbal);

    expect(estado.elementos()).toHaveLength(0);
  });
  describe('revista sin conexión (D-119, parte E)', () => {
    const CON_REVISTA = catalogo(ID_YANBAL, 'Campaña 12 · 2026', {
      paginas: { estado: 'LISTA', total: 3, url: `/api/v1/catalogos/${ID_YANBAL}/paginas` },
    });

    it('en el celular guarda las páginas de la revista en lugar del PDF', async () => {
      api = crearApiCatalogosFalsa([CON_REVISTA]);
      const estado = crear();
      await estado.cargar();
      const [yanbal] = estado.elementos();
      if (!yanbal) throw new Error('Falta el catálogo');
      expect(yanbal).toMatchObject({ totalPaginas: 3, revistaGuardada: false });

      const actualizado = await estado.descargar(yanbal);

      expect(archivos.descargar).not.toHaveBeenCalled();
      expect(archivos.descargarRevista).toHaveBeenCalledWith(
        ID_YANBAL,
        indicePaginas(ID_YANBAL, 3).paginas,
        expect.any(Function),
      );
      expect(actualizado).toMatchObject({
        rutaLocal: `catalogos/revistas/${ID_YANBAL}`,
        revistaGuardada: true,
        totalPaginas: 3,
      });
      expect(repositorio.filas.get(ID_YANBAL)).toMatchObject({
        rutaLocal: `catalogos/revistas/${ID_YANBAL}`,
        paginas: 3,
      });
    });

    it('si el servidor está redibujando las páginas, guarda el PDF como antes', async () => {
      api = crearApiCatalogosFalsa([CON_REVISTA]);
      api.listarPaginas.mockResolvedValue({ estado: 'PROCESANDO', total: null, paginas: [] });
      const estado = crear();
      await estado.cargar();
      const [yanbal] = estado.elementos();
      if (!yanbal) throw new Error('Falta el catálogo');

      const actualizado = await estado.descargar(yanbal);

      expect(archivos.descargarRevista).not.toHaveBeenCalled();
      expect(actualizado).toMatchObject({ rutaLocal: `catalogos/${ID_YANBAL}.pdf`, revistaGuardada: false });
      expect(repositorio.filas.get(ID_YANBAL)?.paginas).toBeNull();
    });

    it('en el navegador la revista se ve en línea: «Abrir PDF» no guarda páginas', async () => {
      api = crearApiCatalogosFalsa([CON_REVISTA]);
      archivos = crearArchivosFalsos(false);
      const estado = crear();
      await estado.cargar();
      const [yanbal] = estado.elementos();
      if (!yanbal) throw new Error('Falta el catálogo');

      await estado.descargar(yanbal);

      expect(archivos.abrirEnLinea).toHaveBeenCalled();
      expect(archivos.descargarRevista).not.toHaveBeenCalled();
    });

    it('sin conexión la revista guardada se puede ver, pero no abrir como PDF', async () => {
      conectividad.conectado = false;
      repositorio = new RepositorioCatalogosEnMemoria([revistaDescargada(CAMPANIA_YANBAL, 148)]);
      const estado = crear();
      await estado.cargar();
      const [yanbal] = estado.elementos();
      if (!yanbal) throw new Error('Falta el catálogo');

      expect(yanbal).toMatchObject({ totalPaginas: 148, revistaGuardada: true });
      await expect(estado.abrir(yanbal)).rejects.toThrow('PDF');
      expect(archivos.abrir).not.toHaveBeenCalled();
    });

    it('quitar borra la carpeta de la revista y su ficha', async () => {
      repositorio = new RepositorioCatalogosEnMemoria([revistaDescargada(CAMPANIA_YANBAL)]);
      const estado = crear();
      await estado.cargar();
      const [yanbal] = estado.elementos();
      if (!yanbal) throw new Error('Falta el catálogo');
      expect(yanbal.revistaGuardada).toBe(true);

      await estado.quitar(yanbal);

      expect(archivos.borrar).toHaveBeenCalledWith(`catalogos/revistas/${ID_YANBAL}`);
      expect(repositorio.filas.size).toBe(0);
      expect(estado.elementos()[0]).toMatchObject({ rutaLocal: null, revistaGuardada: false });
    });

    it('una revista guardada de un catálogo archivado se borra al listar en línea', async () => {
      repositorio = new RepositorioCatalogosEnMemoria([
        revistaDescargada(catalogo(ID_ARCHIVADO, 'Campaña 11 · 2026')),
      ]);
      const estado = crear();
      await estado.cargar();

      expect(archivos.borrar).toHaveBeenCalledWith(`catalogos/revistas/${ID_ARCHIVADO}`);
      expect(repositorio.filas.size).toBe(0);
    });
  });
});
