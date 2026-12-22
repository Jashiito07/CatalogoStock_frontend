import { GestionCarrito } from '../../carrito/aplicacion/gestion-carrito';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { ApiCatalogos } from '../../catalogos/aplicacion/puertos/api-catalogos.puerto';
import { codigosYanbalLocales, IndiceEncargoEnMemoria } from '../../catalogos/pruebas/datos-de-prueba';
import { Dinero } from '../../compartido/dominio/dinero';
import { SincronizarCatalogo } from '../../productos/aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { CatalogoLocal } from '../../productos/aplicacion/puertos/catalogo-local.puerto';
import { Producto } from '../../productos/dominio/producto';
import { AVON, resumenDe } from '../../productos/pruebas/datos-de-prueba';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { DatosChatbotLocal } from './datos-chatbot.local';

const LABIAL: Producto = {
  id: 'p-1',
  nombre: 'Labial Mate',
  marca: resumenDe(AVON),
  precio: Dinero.desdeTexto('6.50'),
  descripcion: 'Cont. 3 g.',
  disponibilidad: 'DISPONIBLE',
  imagenes: [],
  codigo: '123',
};

function preparar(opciones: { enLinea: boolean; descargado: boolean }) {
  const conectividad = new ConectividadFalsa(opciones.enLinea);
  const listar = vi.fn(async () => []);
  const local = new IndiceEncargoEnMemoria();
  local.codigos = codigosYanbalLocales();
  local.fecha = opciones.descargado ? '2026-12-22T00:00:00Z' : null;
  const catalogo = {
    actualizadoEn: async () => (opciones.descargado ? '2026-12-22T00:00:00Z' : null),
    listarTodos: async () => [LABIAL],
    listarMarcas: async () => [AVON],
    buscarPorIds: async (ids: readonly string[]) => [LABIAL].filter((p) => ids.includes(p.id)),
  } as unknown as CatalogoLocal;
  const ejecutar = vi.fn(async () => undefined);
  const agotado = {
    item: { productoId: 'p-9', nombre: 'Rímel', marcaId: 'm-avon', marcaNombre: 'Avon', precio: LABIAL.precio },
    disponible: false,
    remoto: { disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2027-01-05' },
  };
  const carrito = {
    cargarCarrito: async () => ({ lineas: [agotado, { ...agotado, disponible: true }] }),
    cargarGuardados: async () => [agotado],
  } as unknown as GestionCarrito;
  const datos = new DatosChatbotLocal(
    catalogo,
    { ejecutar } as unknown as SincronizarCatalogo,
    new IndiceEncargo({ listar } as unknown as ApiCatalogos, local, conectividad),
    carrito,
    conectividad,
    () => 'u-1',
  );
  return { datos, ejecutar, listar };
}

describe('DatosChatbotLocal (F10, PA-10)', () => {
  it('une el stock y los códigos por encargo, con los datos exactos del catálogo', async () => {
    const { datos } = preparar({ enLinea: false, descargado: true });
    const { fichas, marcas } = await datos.leer();
    expect(fichas[0]).toMatchObject({ origen: 'STOCK', nombre: 'Labial Mate', descripcion: 'Cont. 3 g.', codigo: null });
    expect(fichas[0]?.precio?.aTexto()).toBe('6.50');
    expect(fichas.filter((f) => f.origen === 'ENCARGO')).toHaveLength(codigosYanbalLocales().length);
    expect(marcas.map((m) => m.nombre)).toEqual(['Avon', 'Yanbal']);
  });

  it.each([true, false])('CA-32: con el catálogo guardado no llama a la API (en línea: %s)', async (enLinea) => {
    const { datos, ejecutar, listar } = preparar({ enLinea, descargado: true });
    expect(await datos.version()).not.toBeNull();
    expect(ejecutar).not.toHaveBeenCalled();
    expect(listar).not.toHaveBeenCalled();
  });

  it('la primera vez descarga si hay conexión; sin ella dice que no hay datos', async () => {
    const conRed = preparar({ enLinea: true, descargado: false });
    await conRed.datos.version();
    expect(conRed.ejecutar).toHaveBeenCalledOnce();
    expect(conRed.listar).toHaveBeenCalledOnce();
    const sinRed = preparar({ enLinea: false, descargado: false });
    expect(await sinRed.datos.version()).toBeNull();
    expect(sinRed.ejecutar).not.toHaveBeenCalled();
  });

  it('CA-09: los agotados del carrito y de Guardados llevan la fecha, sin precio ni repetidos', async () => {
    const { datos } = preparar({ enLinea: true, descargado: true });
    const fichas = await datos.noDisponibles();
    expect(fichas).toHaveLength(1);
    expect(fichas[0]).toMatchObject({ origen: 'NO_DISPONIBLE', precio: null });
    expect(fichas[0]?.estado).toContain('05/01/2027');
  });
});
