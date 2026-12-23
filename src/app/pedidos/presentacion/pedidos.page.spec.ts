import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject } from 'rxjs';

import { CarritoEnPantalla } from '../../carrito/presentacion/carrito-en-pantalla';
import { ABRIR_ENLACE, CONECTIVIDAD, CONTADOR_CARRITO } from '../../compartido/compartido.providers';
import { Dinero } from '../../compartido/dominio/dinero';
import { ErrorApi, ErrorSinConexion } from '../../compartido/dominio/error-api';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_CORREO_VERIFICADO } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { GestionPagos } from '../../pagos/aplicacion/gestion-pagos';
import { ApiPagosFalsa } from '../../pagos/pruebas/dobles';
import { GestionPedidos } from '../aplicacion/gestion-pedidos';
import { crearApiPedidosFalsa, RepositorioPedidosEnMemoria } from '../pruebas/dobles';
import { API_TIENDA } from '../../usuarios/usuarios.providers';
import { DetallePedidoPage } from './detalle-pedido.page';
import { MisPedidosPage } from './mis-pedidos.page';
import { PedidosEnPantalla } from './pedidos-en-pantalla';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));
const USUARIO = SESION_CORREO_VERIFICADO.usuario.id;

describe('Mis pedidos y detalle (F6: CA-16, CA-18, RF-PED-07)', () => {
  let conectividad: ConectividadFalsa;
  let gestion: GestionPedidos;
  let parametros: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let consulta: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let abrirEnlace: ReturnType<typeof vi.fn>;
  let whatsapp: string | null;
  let api: ReturnType<typeof crearApiPedidosFalsa>;

  async function preparar(): Promise<void> {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_CORREO_VERIFICADO));
    await gestor.restaurar();
    parametros = new BehaviorSubject(convertToParamMap({ clave: '' }));
    consulta = new BehaviorSubject(convertToParamMap({}));
    abrirEnlace = vi.fn();
    whatsapp = '+593987654321';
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
        { provide: ActivatedRoute, useValue: { paramMap: parametros.asObservable(), queryParamMap: consulta.asObservable() } },
        { provide: ABRIR_ENLACE, useValue: abrirEnlace },
        { provide: API_TIENDA, useValue: { nombreComercial: async () => 'Carina', whatsapp: async () => whatsapp } },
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
      (api = crearApiPedidosFalsa()),
      {
        lineasParaPedir: async () => [
          { tipo: 'INMEDIATA', productoId: 'p1', nombre: 'Crema hidratante', cantidad: 2, precio: Dinero.desdeTexto('12.50') },
          { tipo: 'ENCARGO', catalogoId: 'c1', codigos: ['2037'], nombre: 'Ohm Now Parfum', cantidad: 1, precio: Dinero.desdeTexto('39.00') },
        ],
        sentenciasQuitar: () => [],
        devolver: async () => [true, false],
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

  it('F9 (CA-29, D-142, D-143): recién creado invita a enviarlo; WhatsApp abre el chat con el resumen y el estado no cambia', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('');
    parametros.next(convertToParamMap({ clave: pedido.clave }));
    consulta.next(convertToParamMap({ nuevo: '1' }));
    const fixture = TestBed.createComponent(DetallePedidoPage);
    fixture.detectChanges();
    await refrescar(fixture);
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('[data-prueba="pedido-nuevo"]')?.textContent).toContain('Envíaselo a tu vendedora');

    elemento.querySelector<HTMLButtonElement>('#pedido-whatsapp')?.click();
    await refrescar(fixture);
    const url = String(abrirEnlace.mock.calls[0]?.[0]);
    expect(url.startsWith('https://wa.me/593987654321?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Crema hidratante');
    expect((await gestion.buscar(USUARIO, pedido.clave))?.estado).toBe('PENDIENTE_SINCRONIZACION');

    // Sin número de la vendedora, WhatsApp deja elegir el contacto (D-142).
    whatsapp = null;
    elemento.querySelector<HTMLButtonElement>('#pedido-whatsapp')?.click();
    await refrescar(fixture);
    expect(String(abrirEnlace.mock.calls[1]?.[0]).startsWith('https://wa.me/?text=')).toBe(true);
  });

  async function abrirDetalle(clave: string) {
    parametros.next(convertToParamMap({ clave }));
    const fixture = TestBed.createComponent(DetallePedidoPage);
    fixture.detectChanges();
    await refrescar(fixture);
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  it('APP-02: un pedido rechazado se devuelve al carrito y dice lo que ya no está', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('');
    conectividad.conectado = true;
    api.crear.mockRejectedValueOnce(new ErrorApi(400, 'DATOS_INVALIDOS', 'No válido.'));
    await pedidos.sincronizar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const aviso = vi.spyOn(TestBed.inject(MessageService), 'add');
    const { fixture, elemento } = await abrirDetalle(pedido.clave);

    elemento.querySelector<HTMLButtonElement>('#pedido-devolver')?.click();
    await refrescar(fixture);
    expect(navegar).toHaveBeenCalledWith(['/carrito']);
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ detail: 'Ya no están disponibles: Ohm Now Parfum.' }));
    expect(await gestion.listar(USUARIO)).toEqual([]);
  });

  it('APP-01: si pudo haber llegado, no promete que no llegará y la cancelación queda por enviar', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('');
    conectividad.conectado = true;
    api.crear.mockRejectedValueOnce(new ErrorSinConexion());
    await pedidos.sincronizar();
    conectividad.conectado = false;
    consulta.next(convertToParamMap({ nuevo: '1' }));
    const { fixture, elemento } = await abrirDetalle(pedido.clave);
    expect(elemento.querySelector('[data-prueba="pedido-nuevo"]')).not.toBeNull();

    elemento.querySelector<HTMLButtonElement>('#pedido-cancelar')?.click();
    await refrescar(fixture);
    expect(document.body.textContent).toContain('pudo haber recibido este pedido');
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Cancelar pedido'))
      ?.click();
    await refrescar(fixture);
    await refrescar(fixture);
    expect(elemento.querySelector('[data-prueba="aviso-cancelacion-pendiente"]')).not.toBeNull();
    expect(elemento.querySelector('[data-prueba="pedido-nuevo"]')).toBeNull();
    expect(elemento.querySelector('#pedido-cancelar')).toBeNull();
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

  it('D-147: sin stock tras la revisión, el Cliente elige antes de pagar; quitar baja el total', async () => {
    const pedidos = TestBed.inject(PedidosEnPantalla);
    const pedido = await pedidos.crear('');
    conectividad.conectado = true;
    await pedidos.sincronizar();
    const [enviado] = api.recibidos;
    if (!enviado) throw new Error('sin pedido');
    api.recibidos.splice(0, 1, {
      ...enviado,
      notaRevision: 'Llega el 20',
      lineas: enviado.lineas.map((l) => (l.tipo === 'INMEDIATA' ? { ...l, senal: 'SIN_STOCK' as const } : l)),
    });
    await pedidos.sincronizar();
    parametros.next(convertToParamMap({ clave: pedido.clave }));
    const fixture = TestBed.createComponent(DetallePedidoPage);
    fixture.detectChanges();
    await refrescar(fixture);
    const elemento = fixture.nativeElement as HTMLElement;

    // Mientras no elige, no puede pagar.
    expect(elemento.querySelector('[data-prueba="decidir-antes-de-pagar"]')).not.toBeNull();
    expect(elemento.querySelector('app-pago-pedido')).toBeNull();
    expect(elemento.textContent).toContain('¿Esperas a que llegue o lo quitas del pedido?');

    elemento.querySelector<HTMLButtonElement>('[data-prueba="quitar-linea"]')?.click();
    await refrescar(fixture);
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button'))
      .find((b) => b.textContent?.includes('Quitar'))
      ?.click();
    await refrescar(fixture);
    await refrescar(fixture);

    expect(api.modificar).toHaveBeenCalledTimes(1);
    expect(elemento.querySelectorAll('[data-prueba="linea-pedido"]')).toHaveLength(1);
    expect(elemento.querySelector('[data-prueba="total-pedido"]')?.textContent).toContain('$39.00');
    expect(elemento.querySelector('[data-prueba="decidir-antes-de-pagar"]')).toBeNull();
    expect(elemento.querySelector('app-pago-pedido')).not.toBeNull();
  });
});
