import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { REDUCTOR_IMAGEN } from '../../../compartido/compartido.providers';
import { ErrorApi } from '../../../compartido/dominio/error-api';
import { EstadoPedido } from '../../../pedidos/dominio/pedido';
import { ConectividadFalsa } from '../../../usuarios/pruebas/dobles';
import { GestionPagos } from '../../aplicacion/gestion-pagos';
import { MENSAJE_COMPROBANTE_FALTA, MENSAJE_COMPROBANTE_TIPO, MENSAJE_MONTO, MENSAJE_PARTE, MENSAJE_REFERENCIA } from '../../dominio/pago';
import { ApiPagosFalsa, ID_PEDIDO, pagoEfectivo, pagoServidor } from '../../pruebas/dobles';
import { PagoPedidoComponent } from './pago-pedido.component';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('PagoPedidoComponent (F7: CA-24, CA-25, RN-01, PA-05)', () => {
  let api: ApiPagosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<PagoPedidoComponent>;
  let elemento: HTMLElement;
  let cambios: number;
  // D-146: el doble «reduce» a JPEG toda foto de más de 5 MB.
  const reductor = {
    reducir: vi.fn((archivo: File, opciones: { maxBytes: number }) => {
      if (archivo.size <= opciones.maxBytes) return Promise.resolve(archivo);
      return Promise.resolve(new File(['x'], 'captura.jpg', { type: 'image/jpeg' }));
    }),
  };

  async function crear(estado: EstadoPedido, enRevision = false, paraOtraPersona = false): Promise<void> {
    avisos = { add: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: MessageService, useValue: avisos },
        { provide: REDUCTOR_IMAGEN, useValue: reductor },
        { provide: GestionPagos, useValue: new GestionPagos(api, new ConectividadFalsa(true), () => 'd0a10000-0000-4000-8000-000000000001') },
      ],
    });
    fixture = TestBed.createComponent(PagoPedidoComponent);
    fixture.componentRef.setInput('idPedido', ID_PEDIDO);
    fixture.componentRef.setInput('estado', estado);
    fixture.componentRef.setInput('enRevision', enRevision);
    fixture.componentRef.setInput('paraOtraPersona', paraOtraPersona);
    cambios = 0;
    fixture.componentInstance.cambiado.subscribe(() => cambios++);
    elemento = fixture.nativeElement as HTMLElement;
    await refrescar();
  }

  async function refrescar(): Promise<void> {
    fixture.detectChanges();
    for (let i = 0; i < 4; i++) await esperar();
    fixture.detectChanges();
  }

  const prueba = (id: string) => elemento.querySelector<HTMLElement>(`[data-prueba="${id}"]`);
  const escribir = (id: string, valor: string) => {
    const campo = elemento.querySelector<HTMLInputElement>(`#${id}`);
    if (campo === null) throw new Error(`Falta el campo ${id}`);
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };
  const elegirArchivo = (archivo: File) =>
    (fixture.componentInstance as unknown as { alSeleccionar(e: { currentFiles: File[] }): void }).alSeleccionar({
      currentFiles: [archivo],
    });

  beforeEach(() => {
    api = new ApiPagosFalsa();
  });

  it('D-124: con el pedido en revisión solo avisa que podrá pagar después', async () => {
    await crear('RECIBIDO', true);
    expect(prueba('pago-espera-revision')).not.toBeNull();
    expect(elemento.querySelector('#pago-transferencia')).toBeNull();
    expect(api.llamadas).toHaveLength(0);
  });

  it.each([
    ['PENDIENTE', 'revisará tu pago de $25.00'],
    ['DEVUELTO', 'te devolvió $25.00'],
    ['SIN_DINERO', 'no llegó a su cuenta'],
  ] as const)('D-189: en un pedido cancelado explica qué pasó con el dinero (%s)', async (devolucion, texto) => {
    api.pagos = [pagoServidor({ devolucion })];
    await crear('CANCELADO');
    expect(prueba('pago-devolucion')?.textContent).toContain(texto);
    expect(api.llamadas.map((l) => l.metodo)).toEqual(['historial']);
  });

  it('un pedido cancelado sin pago no muestra nada', async () => {
    await crear('CANCELADO');
    expect(prueba('pago-devolucion')).toBeNull();
    expect(elemento.querySelector('#pago-transferencia')).toBeNull();
  });

  it('CA-24: «Pagar por transferencia» elige el método y avisa a la pantalla', async () => {
    await crear('RECIBIDO');
    elemento.querySelector<HTMLButtonElement>('#pago-transferencia')?.click();
    await refrescar();
    expect(api.llamadas[0]).toMatchObject({ metodo: 'elegir', idPedido: ID_PEDIDO });
    expect(cambios).toBe(1);
  });

  it('muestra el error claro si el Vendedor no tiene cuentas', async () => {
    api.error = new ErrorApi(409, 'SIN_CUENTAS_BANCARIAS', 'x');
    await crear('RECIBIDO');
    elemento.querySelector<HTMLButtonElement>('#pago-transferencia')?.click();
    await refrescar();
    expect(prueba('pago-error')?.textContent).toContain('todavía no registró una cuenta');
    expect(cambios).toBe(0);
  });

  it('RF-PAG-02: en Pendiente de pago muestra el total y las cuentas, con el monto ya escrito', async () => {
    await crear('PENDIENTE_PAGO');
    expect(prueba('pago-total')?.textContent).toContain('$25.00');
    expect(prueba('pago-cuenta')?.textContent).toContain('2200123456');
    expect(prueba('pago-cuenta')?.textContent).toContain('Ahorros');
    expect(elemento.querySelector<HTMLInputElement>('#pago-monto')?.value).toBe('25.00');
  });

  it('valida antes de enviar: monto, referencia y comprobante', async () => {
    await crear('PENDIENTE_PAGO');
    escribir('pago-monto', '0');
    escribir('pago-referencia', 'x');
    elemento.querySelector<HTMLButtonElement>('#pago-enviar')?.click();
    await refrescar();
    const textos = Array.from(elemento.querySelectorAll('[role="alert"]')).map((e) => e.textContent?.trim());
    expect(textos).toEqual(expect.arrayContaining([MENSAJE_MONTO, MENSAJE_REFERENCIA, MENSAJE_COMPROBANTE_FALTA]));
    elegirArchivo(new File(['x'], 'foto.gif', { type: 'image/gif' }));
    await refrescar();
    expect(elemento.textContent).toContain(MENSAJE_COMPROBANTE_TIPO);
    expect(api.llamadas.filter((l) => l.metodo === 'registrar')).toHaveLength(0);
  });

  it('CA-25 / RN-01: envía monto, fecha, referencia y comprobante; queda en revisión', async () => {
    await crear('PENDIENTE_PAGO');
    escribir('pago-monto', '25,5');
    escribir('pago-referencia', ' REF-777 ');
    elegirArchivo(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    await refrescar();
    expect(prueba('pago-archivo')?.textContent).toContain('foto.jpg');
    elemento.querySelector<HTMLButtonElement>('#pago-enviar')?.click();
    await refrescar();
    const registro = api.llamadas.find((l) => l.metodo === 'registrar');
    expect(registro?.datos).toMatchObject({ monto: '25.50', referencia: 'REF-777', nombreComprobante: 'foto.jpg' });
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Comprobante enviado' }));
    expect(cambios).toBe(1);
  });

  it('D-146: una foto de más de 5 MB se reduce a JPEG y queda lista para enviar', async () => {
    await crear('PENDIENTE_PAGO');
    const pesada = new File(['x'], 'captura.png', { type: 'image/png' });
    Object.defineProperty(pesada, 'size', { value: 9 * 1024 * 1024 });
    elegirArchivo(pesada);
    await refrescar();
    expect(reductor.reducir).toHaveBeenCalledWith(pesada, expect.objectContaining({ formato: 'image/jpeg' }));
    expect(prueba('pago-archivo')?.textContent).toContain('captura.jpg');
    expect(elemento.querySelector('.pago__error')).toBeNull();
  });

  it('sin HTTPS (sin portapapeles moderno) copia el número con el respaldo de selección', async () => {
    await crear('PENDIENTE_PAGO');
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const documento = document as Document & { execCommand: (c: string) => boolean };
    const execOriginal = documento.execCommand;
    const exec = vi.fn(() => true);
    documento.execCommand = exec;
    try {
      const copiar = (fixture.componentInstance as unknown as { copiar(c: unknown): Promise<void> }).copiar;
      await copiar.call(fixture.componentInstance, { numero: '2202463473', banco: 'Banco Pichincha' });
      expect(exec).toHaveBeenCalledWith('copy');
      expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Número copiado' }));
    } finally {
      documento.execCommand = execOriginal;
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('en Pago en revisión avisa la espera y el monto distinto (D-123)', async () => {
    api.pagos = [pagoServidor({ monto: '24.00', montoCoincide: false })];
    await crear('PAGO_EN_REVISION');
    expect(prueba('pago-verificando')).not.toBeNull();
    expect(prueba('pago-monto-distinto')?.textContent).toContain('no coincide');
    expect(elemento.querySelectorAll('[data-prueba="pago-historial"]')).toHaveLength(1);
  });

  it('PA-05: rechazado muestra el motivo y permite volver a pagar', async () => {
    api.pagos = [pagoServidor({ estado: 'RECHAZADO', motivoRechazo: 'No llegó a mi cuenta' })];
    await crear('PAGO_RECHAZADO');
    expect(prueba('pago-rechazado')?.textContent).toContain('No llegó a mi cuenta');
    elemento.querySelector<HTMLButtonElement>('#pago-transferencia')?.click();
    await refrescar();
    expect(api.llamadas.some((l) => l.metodo === 'elegir')).toBe(true);
    expect(cambios).toBe(1);
  });

  it('D-191: pedir efectivo avisa a la pantalla y queda esperando al Vendedor', async () => {
    await crear('RECIBIDO');
    elemento.querySelector<HTMLButtonElement>('#pago-efectivo')?.click();
    await refrescar();
    expect(api.llamadas[0]).toMatchObject({ metodo: 'efectivo', idPedido: ID_PEDIDO });
    expect(cambios).toBe(1);
    api.pagos = [pagoEfectivo()];
    fixture.componentRef.setInput('estado', 'PAGO_EN_REVISION');
    await refrescar();
    expect(prueba('pago-efectivo-esperando')?.textContent).toContain('Esperando que tu vendedor lo acepte');
    expect(prueba('pago-historial')?.textContent).toContain('En efectivo');
  });

  it('D-191: aceptado dice cuánto tener listo; cobrado, que ya lo recibió', async () => {
    api.pagos = [pagoEfectivo({ estado: 'CONFIRMADO', porCobrar: true })];
    await crear('CONFIRMADO');
    expect(prueba('pago-efectivo-aceptado')?.textContent).toContain('Ten listos $25.00');
    api.pagos = [pagoEfectivo({ estado: 'CONFIRMADO' })];
    fixture.componentRef.setInput('estado', 'ENTREGADO');
    await refrescar();
    expect(prueba('pago-confirmado')?.textContent).toContain('recibió tus $25.00 en efectivo');
  });

  it('D-191: si el Vendedor pidió transferencia, ya no ofrece el efectivo', async () => {
    api.pagos = [pagoEfectivo({ estado: 'RECHAZADO', motivoRechazo: 'Prefiero transferencia' })];
    await crear('PAGO_RECHAZADO');
    expect(prueba('pago-rechazado')?.textContent).toContain('prefiere que pagues por transferencia');
    expect(elemento.querySelector('#pago-transferencia')).not.toBeNull();
    expect(elemento.querySelector('#pago-efectivo')).toBeNull();
  });

  it('D-196: transfiere una parte y dice cuánto queda en efectivo', async () => {
    await crear('RECIBIDO');
    elemento.querySelector<HTMLButtonElement>('#pago-mixto')?.click();
    await refrescar();
    expect(api.llamadas[0]?.metodo).toBe('elegir');
    fixture.componentRef.setInput('estado', 'PENDIENTE_PAGO');
    await refrescar();
    expect(prueba('pago-mixto-ayuda')).not.toBeNull();
    expect(elemento.querySelector<HTMLInputElement>('#pago-monto')?.value).toBe('');
    elegirArchivo(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    escribir('pago-monto', '25');
    elemento.querySelector<HTMLButtonElement>('#pago-enviar')?.click();
    await refrescar();
    expect(elemento.textContent).toContain(MENSAJE_PARTE);
    expect(api.llamadas.some((l) => l.metodo === 'registrar')).toBe(false);
    escribir('pago-monto', '15,5');
    await refrescar();
    expect(prueba('pago-resto')?.textContent).toContain('$9.50');
    elemento.querySelector<HTMLButtonElement>('#pago-enviar')?.click();
    await refrescar();
    expect(api.llamadas.find((l) => l.metodo === 'registrar')?.datos).toMatchObject({ monto: '15.50', mixto: true });
  });

  it.each([
    ['PAGO_EN_REVISION', {}, 'los $10.00 que faltan en efectivo'],
    ['PREPARADO', { estado: 'CONFIRMADO', porCobrar: true }, 'Ten listos $10.00'],
    ['ENTREGADO', { estado: 'CONFIRMADO' }, '$15.00 por transferencia y $10.00 en efectivo'],
    ['CANCELADO', { estado: 'CONFIRMADO', devolucion: 'DEVUELTO', montoRecibido: '25.00' }, 'te devolvió $25.00'],
  ] as const)('D-196: explica el pago mixto en cada paso (%s)', async (estado, parcial, texto) => {
    api.pagos = [pagoServidor({ metodo: 'MIXTO', monto: '15.00', montoEfectivo: '10.00', ...parcial })];
    await crear(estado);
    expect(elemento.textContent).toContain(texto);
  });

  it('D-198: por encomienda no se paga todo en efectivo, pero sí una parte', async () => {
    await crear('RECIBIDO');
    fixture.componentRef.setInput('porEncomienda', true);
    await refrescar();
    expect(elemento.querySelector('#pago-efectivo')).toBeNull();
    expect(elemento.querySelector('#pago-mixto')).not.toBeNull();
    expect(prueba('pago-solo-transferencia')?.textContent).toContain('encomienda');
  });

  it('D-192: un pedido para otra persona no ofrece pagar todo en efectivo y dice por qué', async () => {
    await crear('RECIBIDO', false, true);
    expect(elemento.querySelector('#pago-transferencia')).not.toBeNull();
    expect(elemento.querySelector('#pago-efectivo')).toBeNull();
    expect(prueba('pago-solo-transferencia')).not.toBeNull();
  });

  it.each([
    [{ lectura: 'NO_PARECE', repetido: false }, 'no parece un comprobante'],
    [{ lectura: 'PARECE', repetido: true }, 'Ya usaste esta imagen'],
  ] as const)('D-193 / D-194: avisa, pero deja enviar sin referencia (%o)', async (revision, texto) => {
    api.revision = revision;
    await crear('PENDIENTE_PAGO');
    elegirArchivo(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    await refrescar();
    expect(prueba('pago-aviso-comprobante')?.textContent).toContain(texto);
    elemento.querySelector<HTMLButtonElement>('#pago-enviar')?.click();
    await refrescar();
    expect(api.llamadas.find((l) => l.metodo === 'registrar')?.datos).toMatchObject({ referencia: '' });
  });

  it('al cambiar de paso queda un solo aviso, el del estado nuevo', async () => {
    api.pagos = [pagoServidor()];
    await crear('PAGO_EN_REVISION');
    expect(prueba('pago-verificando')).not.toBeNull();
    api.pagos = [pagoServidor({ estado: 'CONFIRMADO' })];
    fixture.componentRef.setInput('estado', 'PAGO_CONFIRMADO');
    await refrescar();
    expect(prueba('pago-verificando')).toBeNull();
    expect(prueba('pago-confirmado')?.textContent).toContain('confirmó el pago');
    expect(elemento.querySelectorAll('p-message[role="status"]')).toHaveLength(1);
  });

  it('con el pago confirmado lo dice y no pide las cuentas', async () => {
    api.pagos = [pagoServidor({ estado: 'CONFIRMADO' })];
    await crear('PREPARADO');
    expect(prueba('pago-confirmado')).not.toBeNull();
    expect(api.llamadas.some((l) => l.metodo === 'transferencia')).toBe(false);
  });
});
