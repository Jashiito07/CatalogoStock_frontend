import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import {
  CatalogoParaCarritoFalso,
  ConsultaDisponibilidadFalsa,
  productoParaCarrito,
  RepositorioCarritoEnMemoria,
} from '../pruebas/dobles';
import { ErrorProductoNoDisponible, GestionCarrito } from './gestion-carrito';

const ANA = 'usuario-ana';
const LUIS = 'usuario-luis';

function preparar(conectado = true) {
  const repositorio = new RepositorioCarritoEnMemoria();
  const catalogo = new CatalogoParaCarritoFalso([
    productoParaCarrito('crema', '12.50', 'Crema hidratante'),
    productoParaCarrito('labial', '7.99', 'Labial rojo'),
  ]);
  const disponibilidad = new ConsultaDisponibilidadFalsa({
    perfume: { disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' },
  });
  const conectividad = new ConectividadFalsa(conectado);
  const gestion = new GestionCarrito(
    repositorio,
    catalogo,
    disponibilidad,
    conectividad,
    () => new Date('2026-12-05T15:00:00.000Z'),
  );
  return { repositorio, catalogo, disponibilidad, conectividad, gestion };
}

describe('GestionCarrito (F5: RF-CAR-01 a RF-CAR-06)', () => {
  it('RF-CAR-01: agrega sin conexión con una copia del producto, y suma 1 si ya estaba', async () => {
    const { gestion, repositorio } = preparar(false);

    expect(await gestion.agregar(ANA, 'crema')).toBe('agregado');
    expect(await gestion.agregar(ANA, 'crema')).toBe('aumentado');

    const [item] = await repositorio.listarCarrito(ANA);
    expect(item).toMatchObject({ productoId: 'crema', nombre: 'Crema hidratante', marcaNombre: 'Yanbal', cantidad: 2 });
    expect(item?.precio.aTexto()).toBe('12.50');
    const { resumen } = await gestion.cargarCarrito(ANA);
    expect(resumen.subtotal.aTexto()).toBe('25.00');
    expect(resumen.unidades).toBe(2);
  });

  it('D-87: no pasa de 99 unidades', async () => {
    const { gestion } = preparar();
    await gestion.agregar(ANA, 'crema');
    await gestion.cambiarCantidad(ANA, 'crema', 99);

    expect(await gestion.agregar(ANA, 'crema')).toBe('maximo');
    await gestion.cambiarCantidad(ANA, 'crema', 500);
    expect((await gestion.cargarCarrito(ANA)).lineas[0]?.item.cantidad).toBe(99);
  });

  it('RF-CAR-02 / CA-13: cambiar la cantidad recalcula el subtotal exacto', async () => {
    const { gestion } = preparar();
    await gestion.agregar(ANA, 'labial');
    await gestion.cambiarCantidad(ANA, 'labial', 3);

    expect((await gestion.cargarCarrito(ANA)).resumen.subtotal.aTexto()).toBe('23.97');
  });

  it('D-88: no se agrega un producto que ya no está en el catálogo guardado', async () => {
    const { gestion } = preparar();
    await expect(gestion.agregar(ANA, 'perfume')).rejects.toBeInstanceOf(ErrorProductoNoDisponible);
  });

  it('CA-14: eliminar lo saca del carrito y baja el subtotal', async () => {
    const { gestion } = preparar();
    await gestion.agregar(ANA, 'crema');
    await gestion.agregar(ANA, 'labial');

    await gestion.eliminar(ANA, 'crema');

    const { lineas, resumen } = await gestion.cargarCarrito(ANA);
    expect(lineas.map((l) => l.item.productoId)).toEqual(['labial']);
    expect(resumen.subtotal.aTexto()).toBe('7.99');
  });

  it('RF-CAR-05 / RF-CAR-06 / CA-15: guardar para después y volver al carrito', async () => {
    const { gestion } = preparar();
    await gestion.agregar(ANA, 'crema');

    await gestion.moverAGuardados(ANA, 'crema');
    expect((await gestion.cargarCarrito(ANA)).lineas).toHaveLength(0);
    expect((await gestion.cargarGuardados(ANA)).map((l) => l.item.productoId)).toEqual(['crema']);

    await gestion.moverAlCarrito(ANA, 'crema');
    expect((await gestion.cargarGuardados(ANA))).toHaveLength(0);
    expect((await gestion.cargarCarrito(ANA)).lineas[0]?.item.cantidad).toBe(1);
  });

  it('guardar desde el detalle no duplica si ya estaba guardado', async () => {
    const { gestion } = preparar();
    await gestion.guardarParaDespues(ANA, 'labial');
    await gestion.guardarParaDespues(ANA, 'labial');
    expect(await gestion.cargarGuardados(ANA)).toHaveLength(1);
  });

  it('D-88 / CA-09: un guardado que salió del catálogo se consulta con conexión y muestra la fecha', async () => {
    const { gestion, catalogo, disponibilidad } = preparar();
    catalogo.productos.push(productoParaCarrito('perfume', '30.00', 'Perfume'));
    await gestion.guardarParaDespues(ANA, 'perfume');
    catalogo.productos = catalogo.productos.filter((p) => p.id !== 'perfume');

    const [linea] = await gestion.cargarGuardados(ANA);

    expect(disponibilidad.llamadas).toEqual([['perfume']]);
    expect(linea).toMatchObject({
      disponible: false,
      remoto: { disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' },
    });
    await expect(gestion.moverAlCarrito(ANA, 'perfume')).rejects.toBeInstanceOf(ErrorProductoNoDisponible);
  });

  it('sin conexión o si la consulta falla, no hay fecha pero el carrito se muestra igual', async () => {
    const { gestion, catalogo, disponibilidad, conectividad } = preparar();
    await gestion.agregar(ANA, 'crema');
    catalogo.productos = [];
    conectividad.conectado = false;

    expect((await gestion.cargarCarrito(ANA)).lineas[0]).toMatchObject({ disponible: false, remoto: null });
    expect(disponibilidad.llamadas).toHaveLength(0);

    conectividad.conectado = true;
    disponibilidad.fallo = new Error('500');
    expect((await gestion.cargarCarrito(ANA)).lineas[0]).toMatchObject({ disponible: false, remoto: null });
  });

  it('D-89: cada cuenta tiene su carrito y borrarDeCuenta solo borra el de esa cuenta', async () => {
    const { gestion } = preparar();
    await gestion.agregar(ANA, 'crema');
    await gestion.agregar(LUIS, 'labial');
    await gestion.guardarParaDespues(ANA, 'labial');

    expect((await gestion.cargarCarrito(LUIS)).lineas.map((l) => l.item.productoId)).toEqual(['labial']);

    await gestion.borrarDeCuenta(ANA);
    expect((await gestion.cargarCarrito(ANA)).lineas).toHaveLength(0);
    expect(await gestion.cargarGuardados(ANA)).toHaveLength(0);
    expect((await gestion.cargarCarrito(LUIS)).lineas).toHaveLength(1);
  });
});
