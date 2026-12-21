import { codigosYanbalLocales, IndiceEncargoEnMemoria } from '../../catalogos/pruebas/datos-de-prueba';
import { construirLineasEncargo, crearEncargo } from '../dominio/encargo';
import { RepositorioCarritoEnMemoria } from '../pruebas/dobles';
import { GestionEncargos } from './gestion-encargos';

const USUARIO = 'cliente-1';
const codigo = (c: string) => codigosYanbalLocales().find((x) => x.codigo === c)!;

describe('GestionEncargos (F5b: D-91, D-94, D-95, D-111)', () => {
  let repositorio: RepositorioCarritoEnMemoria;
  let local: IndiceEncargoEnMemoria;
  let gestion: GestionEncargos;

  beforeEach(() => {
    repositorio = new RepositorioCarritoEnMemoria();
    local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    gestion = new GestionEncargos(
      repositorio,
      { vigentes: (claves) => local.buscarClaves(claves) },
      () => new Date('2026-12-06T10:00:00.000Z'),
    );
  });

  it('agrega un código; repetirlo suma una unidad hasta 99 (D-87)', async () => {
    expect(await gestion.agregar(USUARIO, codigo('2037'))).toBe('agregado');
    expect(await gestion.agregar(USUARIO, codigo('2037'))).toBe('aumentado');
    await gestion.cambiarCantidad(USUARIO, (await repositorio.listarEncargos(USUARIO))[0]!.clave, 99);
    expect(await gestion.agregar(USUARIO, codigo('2037'))).toBe('maximo');

    const [linea] = await gestion.cargar(USUARIO);
    expect(linea?.item.cantidad).toBe(99);
    expect(linea?.total.aTexto()).toBe('3861.00');
  });

  it('D-119: desde la revista se agrega con cantidad; si ya estaba la suma, sin pasar de 99', async () => {
    expect(await gestion.agregar(USUARIO, codigo('2037'), null, 3)).toBe('agregado');
    expect((await repositorio.listarEncargos(USUARIO))[0]?.cantidad).toBe(3);

    expect(await gestion.agregar(USUARIO, codigo('2037'), null, 2)).toBe('aumentado');
    expect((await repositorio.listarEncargos(USUARIO))[0]?.cantidad).toBe(5);

    expect(await gestion.agregar(USUARIO, codigo('2037'), null, 500)).toBe('aumentado');
    expect((await repositorio.listarEncargos(USUARIO))[0]?.cantidad).toBe(99);
    expect(await gestion.agregar(USUARIO, codigo('2037'), null, 1)).toBe('maximo');
  });

  it('una cantidad inválida cuenta como 1', async () => {
    await gestion.agregar(USUARIO, codigo('79968'), null, Number.NaN);
    await gestion.agregar(USUARIO, codigo('2037'), null, 0);
    expect((await repositorio.listarEncargos(USUARIO)).map((i) => i.cantidad)).toEqual([1, 1]);
  });

  it('D-111: un código de SET de combinación no se agrega solo; con la otra parte es una sola línea', async () => {
    await expect(gestion.agregar(USUARIO, codigo('4683'))).rejects.toThrow('falta el código de la otra parte');
    await expect(gestion.agregar(USUARIO, codigo('4683'), codigo('5013'))).rejects.toThrow();

    // El orden no importa: la parte 1 va primero.
    await gestion.agregar(USUARIO, codigo('5104'), codigo('4683'));
    const [linea] = await gestion.cargar(USUARIO);
    expect(linea?.item.codigos).toEqual(['4683', '5104']);
    expect(linea?.item.nombre).toBe('Set: Rímel Alargador – Negro + Delineador Tattoo');
    expect(linea?.precioActual.aTexto()).toBe('19.50');
    expect(linea?.disponible).toBe(true);
  });

  it('D-171: una oferta 2x1 lleva el 1.º y el 2.º en una línea y se cobra una sola vez', async () => {
    const rosa = codigo('4082');
    const coral = { ...rosa, codigo: '4084', nombre: 'Hydra-Lip Labial – Coral' };
    const deOtraPagina = { ...rosa, codigo: '4167', pagina: 73 };
    local.codigos = [...local.codigos, coral, deOtraPagina];
    await expect(gestion.agregar(USUARIO, rosa)).rejects.toThrow('falta elegir el segundo');
    await expect(gestion.agregar(USUARIO, rosa, deOtraPagina)).rejects.toThrow();
    await expect(gestion.agregar(USUARIO, rosa, codigo('2037'))).rejects.toThrow();

    // Elegidos al revés son la misma pareja: suma una unidad, no crea otra línea.
    expect(await gestion.agregar(USUARIO, rosa, coral)).toBe('agregado');
    expect(await gestion.agregar(USUARIO, coral, rosa)).toBe('aumentado');
    // El tono va en el nombre aunque el catálogo solo lo diga en la descripción (D-165).
    const esmalte = { ...codigo('2037'), codigo: '785', nombre: 'Esmalte', descripcion: 'Tono: Red Glow. Cont. 8 ml.' };
    expect(crearEncargo(esmalte, null, '').nombre).toBe('Esmalte – Red Glow');
    // También se puede llevar dos veces el mismo.
    await gestion.agregar(USUARIO, rosa, rosa);

    const [pareja, repetido] = await gestion.cargar(USUARIO);
    expect(pareja?.item.codigos).toEqual(['4082', '4084']);
    expect(pareja?.item.nombre).toBe('2x1: Hydra-Lip Labial – Rosa + Hydra-Lip Labial – Coral');
    expect(pareja?.total.aTexto()).toBe('36.00');
    expect(repetido?.item.codigos).toEqual(['4082', '4082']);
    expect(repetido?.disponible).toBe(true);
    expect(repetido?.total.aTexto()).toBe('18.00');
  });

  it('D-86: avisa si el precio cambió en el índice; si un código sale del índice no suma', async () => {
    await gestion.agregar(USUARIO, codigo('2037'));
    await gestion.agregar(USUARIO, codigo('5104'), codigo('4683'));
    local.codigos = local.codigos
      .filter((c) => c.codigo !== '5104')
      .map((c) => (c.codigo === '2037' ? { ...c, precio: codigo('4082').precio } : c));

    const [ohm, set] = await gestion.cargar(USUARIO);
    expect(ohm?.precioAnterior?.aTexto()).toBe('39.00');
    expect(ohm?.precioActual.aTexto()).toBe('18.00');
    expect(set?.disponible).toBe(false);
    expect(set?.total.aTexto()).toBe('0.00');
  });

  it('eliminar quita solo ese encargo', async () => {
    await gestion.agregar(USUARIO, codigo('2037'));
    await gestion.agregar(USUARIO, codigo('79968'));
    const [primero] = await repositorio.listarEncargos(USUARIO);
    await gestion.eliminar(USUARIO, primero!.clave);
    expect((await repositorio.listarEncargos(USUARIO)).map((i) => i.codigos)).toEqual([['79968']]);
  });

  it('dominio: un código suelto que pasó a ser parte de un SET ya no vale solo', () => {
    const item = crearEncargo(codigo('2037'), null, '2026-12-06T10:00:00.000Z');
    const cambiado = { ...codigo('2037'), combinacion: { grupo: 'p1-1', parte: 1 as const } };
    const [linea] = construirLineasEncargo([item], new Map([[`${cambiado.catalogoId}:2037`, cambiado]]));
    expect(linea?.disponible).toBe(false);
  });
});
