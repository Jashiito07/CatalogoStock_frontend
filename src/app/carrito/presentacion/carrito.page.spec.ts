import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { BASE_DATOS_LOCAL, CONECTIVIDAD, CONTADOR_CARRITO } from '../../compartido/compartido.providers';
import { crearEstadoCatalogoLocalFalso } from '../../productos/pruebas/estado-catalogo-local-falso';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import {
  CAMPANIA_YANBAL,
  codigosYanbalLocales,
  crearApiCatalogosFalsa,
  IndiceEncargoEnMemoria,
} from '../../catalogos/pruebas/datos-de-prueba';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_CORREO_VERIFICADO } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { GestionCarrito } from '../aplicacion/gestion-carrito';
import { GestionEncargos } from '../aplicacion/gestion-encargos';
import { GestionPedidos } from '../../pedidos/aplicacion/gestion-pedidos';
import { CarritoParaPedidosLocal } from '../../pedidos/infraestructura/carrito-para-pedidos';
import { crearApiPedidosFalsa, RepositorioPedidosEnMemoria } from '../../pedidos/pruebas/dobles';
import {
  CatalogoParaCarritoFalso,
  ConsultaDisponibilidadFalsa,
  productoParaCarrito,
  RepositorioCarritoEnMemoria,
} from '../pruebas/dobles';
import { album, proveerFidelidadFalsa } from '../../fidelidad/pruebas/dobles';
import { ResultadoFidelidad } from '../../fidelidad/aplicacion/gestion-fidelidad';
import { CarritoEnPantalla } from './carrito-en-pantalla';
import { CarritoPage } from './carrito.page';
import { FormularioEntrega } from '../../pedidos/dominio/entrega';
import { API_TIENDA } from '../../usuarios/usuarios.providers';
import { GuardadosPage } from './guardados.page';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));
const USUARIO = SESION_CORREO_VERIFICADO.usuario.id;

describe('Carrito y Guardados (F5: CA-13, CA-14, CA-15, RNF-12)', () => {
  let repositorio: RepositorioCarritoEnMemoria;
  let catalogo: CatalogoParaCarritoFalso;
  let gestion: GestionCarrito;
  let indiceLocal: IndiceEncargoEnMemoria;
  let indice: IndiceEncargo;
  let encargos: GestionEncargos;
  let pedidos: GestionPedidos;
  let repositorioPedidos: RepositorioPedidosEnMemoria;
  let api: ReturnType<typeof crearApiPedidosFalsa>;
  let conectividad: ConectividadFalsa;
  let catalogoLocal: ReturnType<typeof crearEstadoCatalogoLocalFalso>;
  let fidelidad: ResultadoFidelidad;

  async function prepararModulo(): Promise<void> {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_CORREO_VERIFICADO));
    await gestor.restaurar();
    catalogoLocal = crearEstadoCatalogoLocalFalso();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'catalogo', children: [] },
          { path: 'pedidos/:clave', children: [] },
        ]),
        catalogoLocal.proveedor,
        MessageService,
        { provide: GestorSesion, useValue: gestor },
        { provide: GestionCarrito, useValue: gestion },
        { provide: IndiceEncargo, useValue: indice },
        { provide: GestionEncargos, useValue: encargos },
        { provide: GestionPedidos, useValue: pedidos },
        { provide: CONECTIVIDAD, useValue: conectividad },
        { provide: API_TIENDA, useValue: { delivery: async () => ({ costo: '2.00', ciudad: 'Portoviejo' }) } },
        { provide: BASE_DATOS_LOCAL, useValue: { ejecutar: async () => undefined, consultar: async () => [] } },
        proveerFidelidadFalsa(fidelidad),
        { provide: CONTADOR_CARRITO, useFactory: () => TestBed.inject(CarritoEnPantalla).contador },
      ],
    });
  }

  async function abrir<T>(pagina: Type<T>): Promise<{ fixture: ComponentFixture<T>; elemento: HTMLElement }> {
    const fixture = TestBed.createComponent(pagina);
    await TestBed.inject(CarritoEnPantalla).recargar();
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  /** D-195: la forma de entrega se elige siempre. */
  function elegirEntrega(fixture: ComponentFixture<CarritoPage>, cambio: Partial<FormularioEntrega>): void {
    (fixture.componentInstance as unknown as { cambiarEntrega(c: Partial<FormularioEntrega>): void }).cambiarEntrega(cambio);
  }

  async function refrescar(fixture: ComponentFixture<unknown>): Promise<void> {
    await esperar();
    await esperar();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    repositorio = new RepositorioCarritoEnMemoria();
    fidelidad = { album: null, enLinea: true };
    indiceLocal = new IndiceEncargoEnMemoria();
    indiceLocal.codigos = codigosYanbalLocales();
    // Sin conexión: se usa el índice guardado (no se descarga en las pruebas de la pantalla).
    indice = new IndiceEncargo(crearApiCatalogosFalsa([CAMPANIA_YANBAL]), indiceLocal, new ConectividadFalsa(false));
    encargos = new GestionEncargos(repositorio, indice);
    conectividad = new ConectividadFalsa(false);
    repositorioPedidos = new RepositorioPedidosEnMemoria((s) => repositorio.aplicar(s));
    api = crearApiPedidosFalsa();
    let n = 0;
    catalogo = new CatalogoParaCarritoFalso([
      productoParaCarrito('crema', '12.50', 'Crema hidratante'),
      productoParaCarrito('labial', '7.99', 'Labial rojo'),
    ]);
    gestion = new GestionCarrito(
      repositorio,
      catalogo,
      new ConsultaDisponibilidadFalsa({
        perfume: { disponibilidad: 'PENDIENTE_REPOSICION', fechaReposicion: '2026-12-20' },
      }),
      new ConectividadFalsa(true),
    );
    pedidos = new GestionPedidos(
      repositorioPedidos,
      api,
      new CarritoParaPedidosLocal(gestion, encargos),
      conectividad,
      () => `6f1c8e2a-1b2c-4d3e-8f90-${String(++n).padStart(12, '0')}`,
    );
    await prepararModulo();
  });

  it('carrito vacío: lo explica y ofrece ir al catálogo', async () => {
    const { elemento } = await abrir(CarritoPage);
    expect(elemento.textContent).toContain('Tu carrito está vacío');
    expect(elemento.querySelector('#carrito-ir-catalogo')?.getAttribute('href')).toBe('/catalogo');
  });

  it('CA-13: muestra cada producto con su total y el subtotal exacto; el contador de la barra suma las unidades', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await gestion.agregar(USUARIO, 'crema');
    await gestion.agregar(USUARIO, 'labial');
    const { elemento } = await abrir(CarritoPage);

    expect(elemento.querySelectorAll('[data-prueba="linea-carrito"]')).toHaveLength(2);
    expect(
      Array.from(elemento.querySelectorAll('[data-prueba="total-linea"]')).map((e) => e.textContent?.trim()),
    ).toEqual(['$25.00', '$7.99']);
    expect(elemento.querySelector('[data-prueba="subtotal"]')?.textContent).toContain('$32.99');
    expect(elemento.textContent).toContain('Entrega inmediata (3 unidades)');
    expect(elemento.querySelector('[data-prueba="seccion-encargo"]')).toBeNull();
    expect(elemento.textContent).toContain('El precio y la disponibilidad finales se confirman al enviar el pedido.');
    expect(elemento.querySelector('[data-prueba="contador-carrito"]')?.textContent).toContain('3');
  });

  it('CA-13: cambiar la cantidad recalcula el subtotal al momento', async () => {
    await gestion.agregar(USUARIO, 'labial');
    const { fixture, elemento } = await abrir(CarritoPage);

    await (fixture.componentInstance as unknown as {
      cambiarCantidad(linea: { id: string; cantidad: number }, valor: number): Promise<void>;
    }).cambiarCantidad({ id: 'labial', cantidad: 1 }, 4);
    await refrescar(fixture);

    expect(elemento.querySelector('[data-prueba="subtotal"]')?.textContent).toContain('$31.96');
  });

  it('CA-13: varios toques seguidos guardan en orden y queda la última cantidad; el control no se bloquea', async () => {
    await gestion.agregar(USUARIO, 'labial');
    const { fixture, elemento } = await abrir(CarritoPage);
    const pagina = fixture.componentInstance as unknown as {
      cambiarCantidad(linea: { id: string; cantidad: number }, valor: number): Promise<void>;
    };

    void pagina.cambiarCantidad({ id: 'labial', cantidad: 1 }, 2);
    void pagina.cambiarCantidad({ id: 'labial', cantidad: 2 }, 3);
    await pagina.cambiarCantidad({ id: 'labial', cantidad: 3 }, 2);
    await refrescar(fixture);

    expect((await repositorio.listarCarrito(USUARIO))[0].cantidad).toBe(2);
    expect(elemento.querySelector('p-inputnumber input')?.hasAttribute('disabled')).toBe(false);
  });

  it('CA-14: quitar pide confirmación; al aceptar sale del carrito y avisa con un toast', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await gestion.agregar(USUARIO, 'labial');
    const { fixture, elemento } = await abrir(CarritoPage);
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    elemento.querySelector<HTMLButtonElement>('[data-prueba="eliminar"]')?.click();
    await refrescar(fixture);
    expect(document.body.textContent).toContain('¿Quitar del carrito?');
    expect((await repositorio.listarCarrito(USUARIO))).toHaveLength(2);

    const aceptar = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')).find(
      (b) => b.textContent?.includes('Quitar'),
    );
    aceptar?.click();
    await refrescar(fixture);

    expect((await repositorio.listarCarrito(USUARIO)).map((i) => i.productoId)).toEqual(['labial']);
    expect(elemento.querySelector('[data-prueba="subtotal"]')?.textContent).toContain('$7.99');
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Producto quitado' }));
  });

  it('D-88 / D-81: tras descargar el catálogo se relee el carrito sin salir de la pantalla', async () => {
    await gestion.agregar(USUARIO, 'labial');
    const { fixture, elemento } = await abrir(CarritoPage);
    expect(elemento.querySelector('[data-prueba="no-disponible"]')).toBeNull();

    // El labial ya no viene en el catálogo descargado.
    catalogo.productos = catalogo.productos.filter((p) => p.id !== 'labial');
    catalogoLocal.estado.version.update((v) => v + 1);
    fixture.detectChanges();
    await refrescar(fixture);

    expect(elemento.querySelector('[data-prueba="no-disponible"]')?.textContent).toContain('No disponible por ahora');
  });

  it('RNF-08: si la base local tarda en abrir, reintenta una vez y no muestra un error falso', async () => {
    await gestion.agregar(USUARIO, 'labial');
    const carrito = TestBed.inject(CarritoEnPantalla);
    await carrito.recargar();
    const lectura = vi.spyOn(gestion, 'cargarCarrito');

    lectura.mockRejectedValueOnce(new Error('La base de datos local no respondió a tiempo.'));
    await Promise.all([carrito.recargar(), carrito.recargar()]);
    expect(carrito.error()).toBeNull();
    expect(carrito.lineas()).toHaveLength(1);

    lectura.mockRejectedValueOnce(new Error('falla')).mockRejectedValueOnce(new Error('falla'));
    await carrito.recargar();
    expect(carrito.error()).toContain('No se pudo leer tu carrito');
  });

  it('D-86 / D-88: avisa el cambio de precio y un producto no disponible no suma', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await gestion.agregar(USUARIO, 'labial');
    catalogo.productos = [productoParaCarrito('crema', '15.00', 'Crema hidratante')];
    const { elemento } = await abrir(CarritoPage);

    expect(elemento.querySelector('[data-prueba="cambio-precio"]')?.textContent).toContain(
      'El precio cambió (antes $12.50)',
    );
    expect(elemento.querySelector('[data-prueba="no-disponible"]')?.textContent).toContain('No disponible por ahora.');
    expect(elemento.querySelector('[data-prueba="subtotal"]')?.textContent).toContain('$15.00');
    expect(elemento.textContent).toContain('Los productos no disponibles no suman al subtotal.');
  });

  it('CA-15 / CA-09: Guardados muestra la fecha de reposición del no disponible y mueve al carrito el disponible', async () => {
    catalogo.productos.push(productoParaCarrito('perfume', '30.00', 'Perfume floral'));
    await gestion.guardarParaDespues(USUARIO, 'perfume');
    await gestion.guardarParaDespues(USUARIO, 'crema');
    catalogo.productos = catalogo.productos.filter((p) => p.id !== 'perfume');
    const { fixture, elemento } = await abrir(GuardadosPage);

    const lineas = Array.from(elemento.querySelectorAll('[data-prueba="linea-guardado"]'));
    const perfume = lineas.find((l) => l.textContent?.includes('Perfume floral'));
    const crema = lineas.find((l) => l.textContent?.includes('Crema hidratante'));
    expect(perfume?.textContent).toContain('Vuelve aprox. el 20/12/2026.');
    expect(perfume?.querySelector<HTMLButtonElement>('[data-prueba="mover-al-carrito"]')?.disabled).toBe(true);

    crema?.querySelector<HTMLButtonElement>('[data-prueba="mover-al-carrito"]')?.click();
    await refrescar(fixture);

    expect((await repositorio.listarCarrito(USUARIO)).map((i) => i.productoId)).toEqual(['crema']);
    expect((await repositorio.listarGuardados(USUARIO)).map((i) => i.productoId)).toEqual(['perfume']);
  });

  const codigo = (c: string) => codigosYanbalLocales().find((x) => x.codigo === c)!;

  it('D-95: carrito con dos secciones, el subtotal de cada una y el total; la insignia suma las dos', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await encargos.agregar(USUARIO, codigo('2037'));
    await encargos.agregar(USUARIO, codigo('2037'));
    await encargos.agregar(USUARIO, codigo('79968'));
    await encargos.agregar(USUARIO, codigo('4082'), codigo('4082'));
    await encargos.agregar(USUARIO, codigo('4683'), codigo('5104'));
    const { elemento } = await abrir(CarritoPage);

    const seccion = elemento.querySelector('[data-prueba="seccion-encargo"]');
    expect(elemento.querySelector('[data-prueba="seccion-inmediata"]')?.textContent).toContain('Crema hidratante');
    expect(seccion?.textContent).toContain('Por encargo: tu vendedor confirma la disponibilidad con la marca.');
    const lineas = Array.from(seccion?.querySelectorAll('[data-prueba="linea-encargo"]') ?? []);
    expect(lineas).toHaveLength(4);
    // D-93: precio de oferta y el normal tachado.
    expect(lineas[0]?.textContent).toContain('Código 2037');
    expect(lineas[0]?.querySelector('s')?.textContent).toContain('$78.00');
    expect(lineas[0]?.querySelector('[data-prueba="total-encargo"]')?.textContent).toContain('$78.00');
    // D-103: el set muestra lo que incluye.
    expect(
      Array.from(lineas[1]?.querySelectorAll('[data-prueba="partes-encargo"] li') ?? []).map((l) => l.textContent),
    ).toEqual(['Ccori Parfum 50 ml', 'Loción Perfumada 200 ml']);
    // D-171: la oferta 2x1 es una línea con sus dos productos, y se cobra una vez.
    expect(lineas[2]?.textContent).toContain('Oferta 2x1');
    expect(lineas[2]?.textContent).toContain('$18.00 por los dos');
    expect(lineas[2]?.querySelector('[data-prueba="total-encargo"]')?.textContent).toContain('$18.00');
    expect(lineas[2]?.querySelector('[data-prueba="nota-dos-por-uno"]')?.textContent).toContain('2x1');
    // D-111: el SET de combinación es una sola línea con los dos códigos.
    expect(lineas[3]?.textContent).toContain('Códigos 4683 + 5104');
    expect(lineas[3]?.textContent).toContain('Rímel Alargador – Negro');
    expect(lineas[3]?.textContent).toContain('Delineador Tattoo');

    // 78.00 + 44.50 + 18.00 + 19.50 = 160.00; total = 12.50 + 160.00.
    expect(elemento.querySelector('[data-prueba="subtotal"]')?.textContent).toContain('$12.50');
    expect(elemento.querySelector('[data-prueba="subtotal-encargo"]')?.textContent).toContain('$160.00');
    expect(elemento.textContent).toContain('Por encargo (5 unidades)');
    // D-137: 2 unidades del 2037 (revista, 39.00) → 5 % en la segunda = 1.95; total 172.50 − 1.95.
    expect(elemento.querySelector('[data-prueba="descuento-promociones"]')?.textContent).toContain('$1.95');
    expect(elemento.querySelector('[data-prueba="total-carrito"]')?.textContent).toContain('$170.55');
    expect(elemento.querySelector('[data-prueba="contador-carrito"]')?.textContent).toContain('6');
  });

  it('D-137: «Desct. por promociones» explica la promoción con un ejemplo del carrito', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await gestion.agregar(USUARIO, 'crema');
    const { fixture, elemento } = await abrir(CarritoPage);

    // Stock: 2 cremas de 12.50 → 10 % en la segunda = 1.25; total 25.00 − 1.25.
    expect(elemento.querySelector('[data-prueba="descuento-promociones"]')?.textContent).toContain('$1.25');
    expect(elemento.querySelector('[data-prueba="total-carrito"]')?.textContent).toContain('$23.75');

    elemento.querySelector<HTMLButtonElement>('#carrito-ver-promo')?.click();
    await refrescar(fixture);
    const aviso = document.body.querySelector('[data-prueba="promo-explicada"]');
    expect(document.body.textContent).toContain('Entiende el desct. por promo con un ejemplo real');
    expect(aviso?.textContent).toContain('Crema hidratante');
    expect(aviso?.querySelector('[data-prueba="promo-dos"]')?.textContent).toContain('$23.75');
    expect(aviso?.querySelector('[data-prueba="promo-descuento"]')?.textContent).toContain('$1.25');
  });

  it('F5b: un encargo cuyo código ya no está en el índice vigente no suma; quitarlo pide confirmación', async () => {
    await encargos.agregar(USUARIO, codigo('2037'));
    await encargos.agregar(USUARIO, codigo('4082'), codigo('4082'));
    indiceLocal.codigos = indiceLocal.codigos.filter((c) => c.codigo !== '2037');
    const { fixture, elemento } = await abrir(CarritoPage);

    expect(elemento.querySelector('[data-prueba="encargo-no-disponible"]')?.textContent).toContain(
      'ya no está en el catálogo vigente',
    );
    expect(elemento.querySelector('[data-prueba="subtotal-encargo"]')?.textContent).toContain('$18.00');

    elemento.querySelector<HTMLButtonElement>('[data-prueba="eliminar-encargo"]')?.click();
    await refrescar(fixture);
    const aceptar = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')).find(
      (b) => b.textContent?.includes('Quitar'),
    );
    aceptar?.click();
    await refrescar(fixture);

    expect((await repositorio.listarEncargos(USUARIO)).map((i) => i.codigos)).toEqual([['4082', '4082']]);
  });

  it('RF-PED-01 / CA-16: crear el pedido sin conexión lo guarda pendiente, vacía el carrito y avisa', async () => {
    await gestion.agregar(USUARIO, 'crema');
    await encargos.agregar(USUARIO, codigo('2037'));
    const { fixture, elemento } = await abrir(CarritoPage);
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');

    elegirEntrega(fixture, { tipo: 'RETIRO' });
    elemento.querySelector<HTMLButtonElement>('#carrito-crear-pedido')?.click();
    await refrescar(fixture);
    expect(document.body.textContent).toContain('¿Crear el pedido?');
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Crear pedido'))
      ?.click();
    await refrescar(fixture);
    await refrescar(fixture);

    const [pedido] = await repositorioPedidos.listar(USUARIO);
    expect(pedido).toMatchObject({ estado: 'PENDIENTE_SINCRONIZACION', envio: 'PENDIENTE' });
    expect(pedido?.lineas.map((l) => [l.tipo, l.nombre])).toEqual([
      ['INMEDIATA', 'Crema hidratante'],
      ['ENCARGO', 'Ohm Now Parfum'],
    ]);
    expect(await repositorio.listarCarrito(USUARIO)).toEqual([]);
    expect(await repositorio.listarEncargos(USUARIO)).toEqual([]);
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Pedido guardado sin conexión' }));
  });

  it('APP-02: lo devuelto al carrito vuelve con su cantidad y repetirlo no suma', async () => {
    const puente = new CarritoParaPedidosLocal(gestion, encargos);
    const [encargo] = codigosYanbalLocales().filter((c) => c.codigo === '2037');
    if (!encargo) throw new Error('sin código');
    const lineas = [
      { tipo: 'INMEDIATA' as const, productoId: 'crema', cantidad: 3, precioVisto: '12.50' },
      { tipo: 'INMEDIATA' as const, productoId: 'ya-no-existe', cantidad: 1, precioVisto: '1.00' },
      { tipo: 'ENCARGO' as const, catalogoId: encargo.catalogoId, codigos: ['2037'], cantidad: 2, precioVisto: '39.00' },
      { tipo: 'ENCARGO' as const, catalogoId: encargo.catalogoId, codigos: ['0000'], cantidad: 1, precioVisto: '1.00' },
    ];
    for (let i = 0; i < 2; i++) expect(await puente.devolver(USUARIO, lineas)).toEqual([true, false, true, false]);
    expect((await repositorio.listarCarrito(USUARIO)).map((x) => [x.productoId, x.cantidad])).toEqual([['crema', 3]]);
    expect((await repositorio.listarEncargos(USUARIO)).map((x) => [x.codigos, x.cantidad])).toEqual([[['2037'], 2]]);
  });

  it('APP-02: con más de 50 productos distintos avisa y no deja crear el pedido', async () => {
    await gestion.agregar(USUARIO, 'crema');
    const { fixture, elemento } = await abrir(CarritoPage);
    expect(elemento.querySelector('[data-prueba="limite-productos"]')).toBeNull();
    const enPantalla = TestBed.inject(CarritoEnPantalla);
    const [linea] = enPantalla.lineas();
    if (!linea) throw new Error('sin línea');
    const muchas = Array.from({ length: 52 }, (_, i) => ({ ...linea, item: { ...linea.item, productoId: `p${i}` } }));
    (enPantalla.lineas as unknown as { set(v: unknown): void }).set(muchas);
    await refrescar(fixture);
    expect(elemento.querySelector('[data-prueba="limite-productos"]')?.textContent).toContain('2 productos');
    expect(elemento.querySelector<HTMLButtonElement>('#carrito-crear-pedido')?.disabled).toBe(true);
  });

  it('D-182: el encargo dice lo que trae gratis y el pedido lo conserva', async () => {
    indiceLocal.codigos = codigosYanbalLocales().map((c) =>
      c.codigo === '2037' ? { ...c, descripcion: 'Cont. 50 ml. ¡GRATIS! Jabón en Barra. Cont. 90 g.' } : c,
    );
    await encargos.agregar(USUARIO, codigo('2037'));
    const { elemento } = await abrir(CarritoPage);
    expect(elemento.querySelector('[data-prueba="regalo-encargo"]')?.textContent).toContain(
      'Incluye gratis: Jabón en Barra, 90 g',
    );
    const pedido = await pedidos.crearDesdeCarrito(USUARIO, '');
    expect(pedido.lineas[0]?.regalo).toBe('Jabón en Barra, 90 g');
  });

  it('D-195: exige elegir la entrega; el delivery suma al total y la encomienda no', async () => {
    await gestion.agregar(USUARIO, 'crema');
    const { fixture, elemento } = await abrir(CarritoPage);
    fixture.componentInstance.ionViewWillEnter();
    const total = () => elemento.querySelector('[data-prueba="total-carrito"]')?.textContent;
    const crear = async () => {
      elemento.querySelector<HTMLButtonElement>('#carrito-crear-pedido')?.click();
      await refrescar(fixture);
    };
    await crear();
    expect(elemento.querySelector('[data-prueba="forma-entrega"]')?.textContent).toContain('Elige cómo recibes tu pedido');

    elegirEntrega(fixture, { tipo: 'ENCOMIENDA' });
    await crear();
    expect(elemento.textContent).toContain('Escribe la ciudad de destino');
    expect(total()).toContain('$12.50');

    elegirEntrega(fixture, { tipo: 'DELIVERY' });
    await crear();
    expect(elemento.textContent).toContain('Escribe la dirección o elige enviar tu ubicación');
    expect(elemento.querySelector('[data-prueba="costo-delivery"]')?.textContent).toContain('$2.00');
    expect(total()).toContain('$14.50');
    expect(document.body.textContent).not.toContain('¿Crear el pedido?');

    elegirEntrega(fixture, { ubicacionPorWhatsapp: true });
    await crear();
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Crear pedido'))
      ?.click();
    await refrescar(fixture);
    await refrescar(fixture);
    const [pedido] = await repositorioPedidos.listar(USUARIO);
    expect([pedido?.entrega?.costo, pedido?.total.aTexto()]).toEqual(['2.00', '14.50']);
    // RN-07: el costo no se envía; lo pone el servidor.
    expect((await repositorioPedidos.pendientes(USUARIO))[0]?.solicitud.entrega).toEqual({
      tipo: 'DELIVERY',
      direccion: null,
      ubicacionPorWhatsapp: true,
      destino: null,
      transporte: null,
    });
  });

  it('D-184: para otra persona exige sus datos de Ecuador y los manda en el pedido', async () => {
    await gestion.agregar(USUARIO, 'crema');
    const { fixture, elemento } = await abrir(CarritoPage);
    expect(elemento.querySelector('[data-prueba="entrega"]')?.textContent).toContain('únicamente en Ecuador');
    const pagina = fixture.componentInstance as unknown as {
      paraOtra: { set(v: boolean): void };
      cambiarRecibe(c: object): void;
    };
    pagina.paraOtra.set(true);
    await refrescar(fixture);
    const crear = () => elemento.querySelector<HTMLButtonElement>('#carrito-crear-pedido')?.click();
    crear();
    await refrescar(fixture);
    expect(document.body.textContent).not.toContain('¿Crear el pedido?');
    expect(elemento.textContent).toContain('Escribe un celular de Ecuador');

    pagina.cambiarRecibe({ nombre: ' María  López ', telefono: '099 123 4567', ciudad: 'Manta' });
    elegirEntrega(fixture, { tipo: 'RETIRO' });
    crear();
    await refrescar(fixture);
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Crear pedido'))
      ?.click();
    await refrescar(fixture);
    await refrescar(fixture);
    const destinatario = { nombre: 'María López', telefono: '+593991234567', ciudad: 'Manta' };
    expect((await repositorioPedidos.listar(USUARIO))[0]?.destinatario).toEqual(destinatario);
    expect((await repositorioPedidos.pendientes(USUARIO))[0]?.solicitud.destinatario).toEqual(destinatario);
  });

  it('la barra muestra Carrito y Guardados como pestañas activas', async () => {
    const fixture = TestBed.createComponent(BarraPestanasComponent);
    fixture.detectChanges();
    const enlaces = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(enlaces).toContain('/carrito');
    expect(enlaces).toContain('/guardados');
  });
  describe('premio de fidelidad (FID, D-99 a D-101)', () => {
    async function crearPedidoDesde(elemento: HTMLElement, fixture: ComponentFixture<CarritoPage>): Promise<void> {
      elegirEntrega(fixture, { tipo: 'RETIRO' });
      elemento.querySelector<HTMLButtonElement>('#carrito-crear-pedido')?.click();
      await refrescar(fixture);
      Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
        .find((b) => b.textContent?.includes('Crear pedido'))
        ?.click();
      await refrescar(fixture);
      await refrescar(fixture);
    }

    it('con un premio disponible ofrece usarlo, estima el ahorro y lo pide al crear el pedido', async () => {
      fidelidad = { album: album({ fichas: 0, premio: { estado: 'DISPONIBLE', pedidoId: null } }), enLinea: true };
      TestBed.resetTestingModule();
      await prepararModulo();
      await gestion.agregar(USUARIO, 'crema');
      await encargos.agregar(USUARIO, codigo('2037'));
      const { fixture, elemento } = await abrir(CarritoPage);
      await refrescar(fixture);

      const bloque = elemento.querySelector('[data-prueba="premio-carrito"]');
      expect(bloque?.textContent).toContain('50 % de descuento en una unidad del producto más económico');
      // Crema 12.50 + perfume 39.00 = 2 unidades → 50 % de la más barata.
      expect(elemento.querySelector('[data-prueba="ahorro-premio"]')?.textContent).toContain('6.25');
      expect(elemento.querySelector('[data-prueba="total-con-premio"]')?.textContent).toContain('45.25');

      await crearPedidoDesde(elemento, fixture);
      expect(document.body.textContent).not.toContain('¿Crear el pedido?');
      const [enCola] = await repositorioPedidos.pendientes(USUARIO);
      expect(enCola?.solicitud.usarPremio).toBe(true);
      const [pedido] = await repositorioPedidos.listar(USUARIO);
      expect(pedido?.premioFidelidad).toBe(true);
    });

    it('«Guardarlo para después» crea el pedido sin pedir el premio', async () => {
      fidelidad = { album: album({ premio: { estado: 'DISPONIBLE', pedidoId: null } }), enLinea: true };
      TestBed.resetTestingModule();
      await prepararModulo();
      await gestion.agregar(USUARIO, 'crema');
      const { fixture, elemento } = await abrir(CarritoPage);
      await refrescar(fixture);
      expect(elemento.querySelector('[data-prueba="premio-carrito"]')?.textContent).toContain('35 % de descuento en tu producto');

      Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="premio-carrito"] .p-togglebutton'))
        .find((b) => b.textContent?.includes('Guardarlo'))
        ?.click();
      await refrescar(fixture);
      expect(elemento.querySelector('[data-prueba="ahorro-premio"]')).toBeNull();

      await crearPedidoDesde(elemento, fixture);
      const [enCola] = await repositorioPedidos.pendientes(USUARIO);
      expect(enCola?.solicitud.usarPremio).toBeUndefined();
    });

    it('sin premio (o con el programa en pausa) no muestra la opción', async () => {
      fidelidad = { album: album({ activo: false, premio: { estado: 'DISPONIBLE', pedidoId: null } }), enLinea: true };
      TestBed.resetTestingModule();
      await prepararModulo();
      await gestion.agregar(USUARIO, 'crema');
      const { fixture, elemento } = await abrir(CarritoPage);
      await refrescar(fixture);
      expect(elemento.querySelector('[data-prueba="premio-carrito"]')).toBeNull();
    });
  });
});
