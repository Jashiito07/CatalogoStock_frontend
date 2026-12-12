import {
  CAMPANIA_LEONISA,
  CAMPANIA_YANBAL,
  catalogo,
  descargado,
  ID_ARCHIVADO,
  ID_YANBAL,
  revistaDescargada,
} from '../pruebas/datos-de-prueba';
import {
  BYTES_POR_PAGINA_REVISTA,
  catalogosRetirados,
  combinarCatalogos,
  elementosDescargados,
  esCatalogo,
  tamanioEnMb,
  tamanioRevistaBytes,
} from './catalogo';

describe('Catálogo PDF (P-033, D-65)', () => {
  it('esCatalogo acepta la forma del contrato', () => {
    expect(esCatalogo(CAMPANIA_YANBAL)).toBe(true);
    expect(esCatalogo({ ...CAMPANIA_YANBAL, archivadoEn: null })).toBe(true);
  });

  it('esCatalogo rechaza ids que no sirven para una ruta local, colores o tamaños inválidos', () => {
    expect(esCatalogo({ ...CAMPANIA_YANBAL, id: '../secreto' })).toBe(false);
    expect(esCatalogo({ ...CAMPANIA_YANBAL, tamanioBytes: 0 })).toBe(false);
    expect(esCatalogo({ ...CAMPANIA_YANBAL, tamanioBytes: 1.5 })).toBe(false);
    expect(esCatalogo({ ...CAMPANIA_YANBAL, estado: 'BORRADOR' })).toBe(false);
    expect(
      esCatalogo({ ...CAMPANIA_YANBAL, marca: { ...CAMPANIA_YANBAL.marca, color: 'rojo' } }),
    ).toBe(false);
    expect(esCatalogo(null)).toBe(false);
  });

  it('combinarCatalogos marca los descargados y respeta el orden del servidor', () => {
    const elementos = combinarCatalogos(
      [CAMPANIA_YANBAL, CAMPANIA_LEONISA],
      [descargado(CAMPANIA_LEONISA)],
    );

    expect(elementos.map((e) => [e.id, e.rutaLocal])).toEqual([
      [CAMPANIA_YANBAL.id, null],
      [CAMPANIA_LEONISA.id, `catalogos/${CAMPANIA_LEONISA.id}.pdf`],
    ]);
    expect(elementos[0]?.urlArchivo).toBe(CAMPANIA_YANBAL.urlArchivo);
  });

  it('combinarCatalogos deja fuera los ARCHIVADO aunque lleguen', () => {
    const archivado = catalogo(ID_ARCHIVADO, 'Campaña 11', { estado: 'ARCHIVADO' });
    expect(combinarCatalogos([CAMPANIA_YANBAL, archivado], [])).toHaveLength(1);
  });

  it('elementosDescargados lista los guardados sin URL del servidor (sin conexión)', () => {
    const [elemento] = elementosDescargados([descargado(CAMPANIA_YANBAL)]);
    expect(elemento).toMatchObject({ id: CAMPANIA_YANBAL.id, urlArchivo: null });
    expect(elemento?.marca).toEqual({ nombre: 'Yanbal', color: '#FC5823', textoSobreColor: '#1E293B' });
  });

  it('catalogosRetirados devuelve los descargados que el servidor ya no publica', () => {
    const viejo = descargado(catalogo(ID_ARCHIVADO, 'Campaña 11'));
    const archivado = catalogo(CAMPANIA_LEONISA.id, 'Campaña 13', { estado: 'ARCHIVADO' });

    const retirados = catalogosRetirados(
      [CAMPANIA_YANBAL, archivado],
      [descargado(CAMPANIA_YANBAL), descargado(CAMPANIA_LEONISA), viejo],
    );

    expect(retirados.map((r) => r.id)).toEqual([CAMPANIA_LEONISA.id, ID_ARCHIVADO]);
  });

  it('tamanioEnMb muestra un decimal y nunca 0.0 MB', () => {
    expect(tamanioEnMb(12 * 1024 * 1024)).toBe('12.0 MB');
    expect(tamanioEnMb(1_572_864)).toBe('1.5 MB');
    expect(tamanioEnMb(2_000)).toBe('0.1 MB');
  });
});

describe('revista guardada en el celular (D-119, parte E)', () => {
  const CON_REVISTA = catalogo(ID_YANBAL, 'Campaña 12 · 2026', {
    paginas: { estado: 'LISTA', total: 148, url: `/api/v1/catalogos/${ID_YANBAL}/paginas` },
  });

  it('en línea marca la revista guardada; si el servidor la está redibujando, se ve igual', () => {
    const guardada = revistaDescargada(CAMPANIA_YANBAL, 148);
    expect(combinarCatalogos([CON_REVISTA], [guardada])[0]).toMatchObject({
      totalPaginas: 148,
      revistaGuardada: true,
      rutaLocal: `catalogos/revistas/${ID_YANBAL}`,
    });
    // CAMPANIA_YANBAL no informa páginas (servidor redibujando o anterior a D-119).
    expect(combinarCatalogos([CAMPANIA_YANBAL], [guardada])[0]).toMatchObject({
      totalPaginas: 148,
      revistaGuardada: true,
    });
    expect(combinarCatalogos([CON_REVISTA], [descargado(CAMPANIA_YANBAL)])[0]).toMatchObject({
      totalPaginas: 148,
      revistaGuardada: false,
    });
  });

  it('sin conexión, solo la revista guardada tiene páginas para ver', () => {
    const lista = elementosDescargados([revistaDescargada(CAMPANIA_YANBAL, 148), descargado(CAMPANIA_LEONISA)]);
    expect(lista.map((e) => [e.totalPaginas, e.revistaGuardada])).toEqual([
      [148, true],
      [null, false],
    ]);
  });

  it('peso aproximado: 180 KB por página (148 páginas ≈ 26 MB)', () => {
    expect(tamanioRevistaBytes(148)).toBe(148 * BYTES_POR_PAGINA_REVISTA);
    expect(tamanioEnMb(tamanioRevistaBytes(148))).toBe('26.0 MB');
    expect(tamanioRevistaBytes(-3)).toBe(0);
  });
});
