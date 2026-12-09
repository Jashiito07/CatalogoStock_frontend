import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject } from 'rxjs';

import { CarritoEnPantalla } from '../../carrito/presentacion/carrito-en-pantalla';
import { CONECTIVIDAD, CONTADOR_CARRITO } from '../../compartido/compartido.providers';
import { Dinero } from '../../compartido/dominio/dinero';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_CORREO_VERIFICADO } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { GestionPagos } from '../../pagos/aplicacion/gestion-pagos';
import { ApiPagosFalsa } from '../../pagos/pruebas/dobles';
import { GestionPedidos } from '../aplicacion/gestion-pedidos';
import { crearApiPedidosFalsa, RepositorioPedidosEnMemoria } from '../pruebas/dobles';
import { DetallePedidoPage } from './detalle-pedido.page';
import { MisPedidosPage } from './mis-pedidos.page';
import { PedidosEnPantalla } from './pedidos-en-pantalla';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));
const USUARIO = SESION_CORREO_VERIFICADO.usuario.id;

describe('Mis pedidos y detalle (F6: CA-16, CA-18, RF-PED-07)', () => {
  let conectividad: ConectividadFalsa;
  let gestion: GestionPedidos;
  let parametros: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  async function preparar(): Promise<void> {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_CORREO_VERIFICADO));
    await gestor.restaurar();
    parametros = new BehaviorSubject(convertToParamMap({ clave: '' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        { provide: GestorSesion, useValue: gestor },
        { provide: GestionPedidos, useValue: gestion },
        { provide: CONECTIVIDAD, useValue: conectividad },
        { provide: GestionPagos, useValue: new GestionPagos(new ApiPagosFalsa(), conectividad, () => 'id') },
        { provide: CarritoEnPantalla, useValue: { recargar: vi.fn(async () => undefined) } },
        { provide: CONTADOR_CARRITO, useValue: () => 0 },
        { provide: ActivatedRoute, useValue: { paramMap: parametros.asObservable() } },
      ],
    });
  }

  async function refrescar(fixture: { detectChanges(): void }): Promise<void> {
    for (let i = 0; i < 4; i++) await esperar();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    conectividad = new ConectividadFalsa(false);
    let n = 0;
    gestion = new GestionPedidos(
      new RepositorioPedidosEnMemoria(),
      crearApiPedidosFalsa(),
      {
        lineasParaPedir: async () => [
          { tipo: 'INMEDIATA', productoId: 'p1', nombre: 'Crema hidratante', cantidad: 2, precio: Dinero.desdeTexto('12.50') },
          { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['2037'], nombre: 'Ohm Now Parfum', cantidad: 1, precio: Dinero.desdeTexto('39.00') },
        ],
        quitarPedidas: async () => undefined,
      },
      conectividad,
      () => `6f1c8e2a-1b2c-4d3e-8f90-${String(++n).padStart(12, '0')}`,
    );
    await preparar();
  });

  it('CA-16: un pedido sin conexión aparece «Pendiente de sincronización» con el aviso de la cola', async () => {
    await TestBed.inject(PedidosEnPantalla).crear('');
    const fixture = TestBed.createComponent(MisPedidosPage);
    fixture.detectChanges();
    await refrescar(fixture);
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelectorAll('[data-prueba="pedido"]')).toHaveLength(1);
    expect(elemento.querySelector('[data-prueba="estado"]')?.textContent).toContain('Pendiente de sincronización');
    expect(elemento.querySelector('[data-prueba="aviso-cola"]')?.textContent).toContain('Tienes 1 pedido sin enviar');
  });

  it('CA-18: al volver la conexión se envía solo y el detalle muestra el número y las secciones', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('Lo recojo');
    conectividad.conectado = true;
    await pedidos.sincronizar();

    parametros.next(convertToParamMap({ clave: pedido.clave }));
    const fixture = TestBed.createComponent(DetallePedidoPage);
    fixture.detectChanges();
    await refrescar(fixture);
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('[data-prueba="titulo-pedido"]')?.textContent).toContain('Pedido P-000001');
    expect(elemento.querySelector('[data-prueba="estado"]')?.textContent).toContain('Recibido');
    expect(elemento.querySelectorAll('[data-prueba="linea-pedido"]')).toHaveLength(2);
    expect(elemento.textContent).toContain('Entrega inmediata');
    expect(elemento.textContent).toContain('Por encargo');
    expect(elemento.querySelector('[data-prueba="total-pedido"]')?.textContent).toContain('$64.00');
    expect(elemento.querySelector('[data-prueba="aviso-sin-enviar"]')).toBeNull();
  });

  it('RF-PED-07: cancelar pide confirmación y deja el pedido Cancelado', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('');
    conectividad.conectado = true;
    await pedidos.sincronizar();
    parametros.next(convertToParamMap({ clave: pedido.clave }));
    const fixture = TestBed.createComponent(DetallePedidoPage);
    fixture.detectChanges();
    await refrescar(fixture);
    const elemento = fixture.nativeElement as HTMLElement;

    elemento.querySelector<HTMLButtonElement>('#pedido-cancelar')?.click();
    await refrescar(fixture);
    expect(document.body.textContent).toContain('¿Cancelar el pedido?');
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Cancelar pedido'))
      ?.click();
    await refrescar(fixture);

    expect((await gestion.buscar(USUARIO, pedido.clave))?.estado).toBe('CANCELADO');
    expect(elemento.querySelector('[data-prueba="estado"]')?.textContent).toContain('Cancelado');
    expect(elemento.querySelector('#pedido-cancelar')).toBeNull();
  });
});
