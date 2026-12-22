import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject } from 'rxjs';

import { AccionesProducto } from '../../carrito/presentacion/acciones-producto';
import { RecordatorioCarrito } from '../../carrito/presentacion/recordatorio-carrito';
import { recordatorioFalso } from '../../carrito/pruebas/dobles';
import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { ABRIR_ENLACE, CONECTIVIDAD } from '../../compartido/compartido.providers';
import { CATALOGO_LOCAL, FOTOS_LOCALES } from '../../productos/productos.providers';
import { crearEstadoCatalogoLocalFalso } from '../../productos/pruebas/estado-catalogo-local-falso';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { SESION_CORREO_VERIFICADO } from '../../usuarios/pruebas/datos-de-prueba';
import { AlmacenSesionEnMemoria, ConectividadFalsa, crearApiFalsa } from '../../usuarios/pruebas/dobles';
import { API_TIENDA } from '../../usuarios/usuarios.providers';
import { ResponderPregunta } from '../aplicacion/responder-pregunta.caso-uso';
import { DatosChatbotEnMemoria } from '../pruebas/datos-de-prueba';
import { ChatbotPage } from './chatbot.page';
import { ConversacionChatbot } from './conversacion-chatbot';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('ChatbotPage (F10)', () => {
  async function montar(producto: string | null = null, olvido: string | null = null) {
    const gestor = new GestorSesion(crearApiFalsa(), new AlmacenSesionEnMemoria(SESION_CORREO_VERIFICADO));
    await gestor.restaurar();
    const parametros = new BehaviorSubject(convertToParamMap(producto === null ? {} : { producto }));
    const abrirEnlace = vi.fn();
    const { estado, proveedor } = crearEstadoCatalogoLocalFalso();
    const actualizar = vi.fn(async () => 1);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        ConversacionChatbot,
        proveedor,
        { provide: ResponderPregunta, useValue: new ResponderPregunta(new DatosChatbotEnMemoria()) },
        { provide: GestorSesion, useValue: gestor },
        { provide: RecordatorioCarrito, useValue: recordatorioFalso(olvido) },
        { provide: IndiceEncargo, useValue: { actualizar } },
        { provide: CONECTIVIDAD, useValue: new ConectividadFalsa(true) },
        { provide: AccionesProducto, useValue: { estaGuardado: () => false, ocupado: () => false } },
        { provide: CATALOGO_LOCAL, useValue: {} },
        { provide: FOTOS_LOCALES, useValue: {} },
        { provide: API_TIENDA, useValue: { whatsapp: async () => '+593987654321', nombreComercial: async () => 'Carina' } },
        { provide: ABRIR_ENLACE, useValue: abrirEnlace },
        { provide: ActivatedRoute, useValue: { queryParamMap: parametros.asObservable() } },
      ],
    });
    const fixture = TestBed.createComponent(ChatbotPage);
    const raiz = fixture.nativeElement as HTMLElement;
    const refrescar = async () => {
      for (let i = 0; i < 4; i++) await esperar();
      fixture.detectChanges();
    };
    const preguntar = async (texto: string) => {
      const campo = raiz.querySelector<HTMLInputElement>('#chat-pregunta')!;
      campo.value = texto;
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
      await refrescar();
    };
    fixture.detectChanges();
    return { fixture, raiz, gestor, estado, parametros, abrirEnlace, actualizar, refrescar, preguntar };
  }

  it('D-182: saluda con el nombre y «Limpiar» se puede deshacer', async () => {
    const { fixture, raiz, preguntar } = await montar();
    expect(raiz.querySelector('#chat-limpiar')).toBeNull();
    await preguntar('Hola');
    const nombre = SESION_CORREO_VERIFICADO.usuario.nombre.split(' ')[0];
    expect(raiz.querySelector('.chat__respuesta')?.textContent).toContain(`¡Hola, ${nombre}!`);

    raiz.querySelector<HTMLButtonElement>('#chat-limpiar')!.click();
    fixture.detectChanges();
    expect(raiz.querySelector('.chat__turno')).toBeNull();
    raiz.querySelector<HTMLButtonElement>('#chat-deshacer')!.click();
    fixture.detectChanges();
    expect(raiz.querySelectorAll('.chat__turno')).toHaveLength(1);
    expect(raiz.querySelector('#chat-deshacer')).toBeNull();
  });

  it('D-186: «chao» se despide y lleva a Inicio, sin buscar un producto', async () => {
    const { raiz, preguntar } = await montar();
    const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const avisar = vi.spyOn(TestBed.inject(MessageService), 'add');
    await preguntar('Chao');
    expect(ir).toHaveBeenCalledWith('/inicio');
    expect(avisar.mock.calls[0]?.[0].summary).toContain('¡Hasta pronto, ');
    expect(raiz.querySelector('.chat__turno')).toBeNull();
  });

  it('responde en la conversación y limpia el campo', async () => {
    const { raiz, preguntar } = await montar();
    await preguntar('¿Cuánto cuesta la crema de manos?');
    expect(raiz.querySelector('.chat__pregunta')?.textContent).toContain('crema de manos');
    expect(raiz.querySelector('.chat__respuesta')?.textContent).toContain('$4.00');
    expect(raiz.querySelector('.chat__tarjeta')?.textContent).toContain('En stock');
    expect(raiz.querySelector<HTMLInputElement>('#chat-pregunta')?.value).toBe('');
  });

  it('lo que es por encargo lleva a su página de la revista', async () => {
    const { raiz, preguntar } = await montar();
    await preguntar('5489');
    expect(raiz.querySelector('a.chat__ver')?.getAttribute('href')).toBe('/catalogos/c-m-yanbal/revista?pagina=10');
  });

  it('RF-ASI-01: una pregunta rápida espera al producto elegido y responde sobre él', async () => {
    const { raiz, preguntar, parametros, refrescar } = await montar('p-Crema de Manos');
    await preguntar('¿Cuánto cuesta?');
    expect(raiz.querySelector('.chat__producto')?.textContent).toContain('Crema de Manos');
    expect(raiz.querySelector('.chat__respuesta')?.textContent).toContain('«Crema de Manos» cuesta $4.00');
    parametros.next(convertToParamMap({}));
    await refrescar();
    expect(raiz.querySelector('.chat__producto')).toBeNull();
  });

  it('RF-BOT-03: sin datos ofrece escribir al vendedor con la pregunta; no lo hace sin conexión', async () => {
    const { fixture, raiz, estado, abrirEnlace, actualizar, preguntar, refrescar } = await montar();
    fixture.componentInstance.ionViewWillEnter();
    await refrescar();
    expect(actualizar).toHaveBeenCalledOnce();
    await preguntar('¿Tienes iPhone 17?');
    const boton = raiz.querySelector<HTMLButtonElement>('.chat__acciones button')!;
    boton.click();
    const enlace = decodeURIComponent(abrirEnlace.mock.calls[0]?.[0] as string);
    expect(enlace).toContain('https://wa.me/593987654321');
    expect(enlace).toContain('Hola Carina');
    expect(enlace).toContain('¿Tienes iPhone 17?');
    estado.enLinea.set(false);
    boton.click();
    expect(abrirEnlace).toHaveBeenCalledOnce();
  });

  it('D-180: con el carrito olvidado pregunta si todo va bien y ofrece ayuda', async () => {
    const { raiz, preguntar } = await montar(null, 'Tienes 2 productos en tu carrito desde hace 1 día.');
    expect(raiz.querySelector('[data-prueba="chat-olvido"]')?.textContent).toContain('¿Todo bien con tu compra?');
    expect(raiz.querySelector('.chat__sugerencias')?.textContent).toContain('¿Cómo pago?');
    await preguntar('¿Cómo pago?');
    expect(raiz.querySelector('.chat__turno')?.textContent).toContain('Pagar por transferencia');
    expect(raiz.querySelector('.chat__acciones a')?.getAttribute('href')).toBe('/pedidos');
  });

  it('al cerrar la sesión se borra la conversación', async () => {
    const { raiz, gestor, preguntar, refrescar } = await montar();
    await preguntar('labial');
    await gestor.borrar();
    await refrescar();
    expect(raiz.querySelector('.chat__turno')).toBeNull();
  });
});
