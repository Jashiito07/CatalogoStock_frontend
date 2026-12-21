import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import {
  CAMPANIA_YANBAL,
  CODIGOS_YANBAL,
  codigosYanbalLocales,
  crearApiCatalogosFalsa,
  ID_YANBAL,
  IndiceEncargoEnMemoria,
} from '../../catalogos/pruebas/datos-de-prueba';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { AgregarPorCodigoComponent } from './agregar-por-codigo.component';
import { CarritoEnPantalla } from './carrito-en-pantalla';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));

describe('AgregarPorCodigoComponent (F5b: D-91, D-94, D-103, D-109, D-111)', () => {
  let local: IndiceEncargoEnMemoria;
  let conectividad: ConectividadFalsa;
  let carrito: { agregarEncargo: ReturnType<typeof vi.fn> };
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<AgregarPorCodigoComponent>;
  let elemento: HTMLElement;

  async function abrir(abierto: boolean | null = true): Promise<void> {
    const indice = new IndiceEncargo(
      crearApiCatalogosFalsa([CAMPANIA_YANBAL], { [ID_YANBAL]: CODIGOS_YANBAL }),
      local,
      conectividad,
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: IndiceEncargo, useValue: indice },
        { provide: CarritoEnPantalla, useValue: carrito },
        { provide: MessageService, useValue: avisos },
      ],
    });
    fixture = TestBed.createComponent(AgregarPorCodigoComponent);
    fixture.componentRef.setInput('abierto', abierto);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await refrescar();
  }

  async function refrescar(): Promise<void> {
    for (let i = 0; i < 4; i++) await esperar();
    fixture.detectChanges();
  }

  async function escribir(selector: string, texto: string): Promise<void> {
    const campo = elemento.querySelector<HTMLInputElement>(selector);
    if (!campo) throw new Error(`No existe ${selector}`);
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function buscar(codigo: string): Promise<void> {
    await escribir('#por-codigo-codigo', codigo);
    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await refrescar();
  }

  beforeEach(() => {
    local = new IndiceEncargoEnMemoria();
    local.codigos = codigosYanbalLocales();
    conectividad = new ConectividadFalsa(false);
    carrito = { agregarEncargo: vi.fn(async () => 'agregado') };
    avisos = { add: vi.fn() };
  });

  it('busca sin conexión en el índice del celular: nombre, precio, normal tachado y aviso por encargo', async () => {
    await abrir();

    await buscar(' 20 37 ');

    const resultado = elemento.querySelector('[data-prueba="resultado-codigo"]');
    expect(resultado?.textContent).toContain('Yanbal · Código 2037 · Pág. 127');
    expect(resultado?.textContent).toContain('Ohm Now Parfum');
    expect(resultado?.querySelector('[data-prueba="precio-codigo"]')?.textContent).toContain('$39.00');
    expect(resultado?.querySelector('[data-prueba="precio-normal"]')?.textContent).toContain('$78.00');
    expect(resultado?.querySelector('[data-prueba="aviso-encargo"]')?.textContent).toContain(
      'Por encargo: tu vendedor confirma la disponibilidad con la marca.',
    );

    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar')?.click();
    await refrescar();
    expect(carrito.agregarEncargo).toHaveBeenCalledWith(expect.objectContaining({ codigo: '2037' }), null);
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Agregado por encargo' }));
    // El formulario queda listo para el siguiente código.
    expect(elemento.querySelector<HTMLInputElement>('#por-codigo-codigo')?.value).toBe('');
    expect(elemento.querySelector('[data-prueba="resultado-codigo"]')).toBeNull();
  });

  it('D-103 y D-109: un set muestra lo que incluye; una oferta 2 X 1 lleva su nota', async () => {
    await abrir();

    await buscar('79968');
    expect(
      Array.from(elemento.querySelectorAll('[data-prueba="partes-set"] li')).map((l) => l.textContent?.trim()),
    ).toEqual(['Ccori Parfum 50 ml', 'Loción Perfumada 200 ml']);

    await buscar('4082');
    expect(elemento.querySelector('[data-prueba="nota-dos-por-uno"]')?.textContent).toContain(
      'Oferta 2x1: pagas uno y te llevas dos.',
    );
  });

  it('D-171: en una oferta 2x1 pide el código del segundo (puede ser el mismo) y agrega los dos juntos', async () => {
    await abrir();
    await buscar('4082');
    expect(elemento.querySelector('[data-prueba="aviso-set"]')?.textContent).toContain('Pagas $18.00 una sola vez');
    expect(elemento.querySelector('#por-codigo-agregar')).toBeNull();

    await escribir('#por-codigo-otra-parte', '2037');
    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar-set')?.click();
    await refrescar();
    expect(elemento.querySelector('[data-prueba="error-otra-parte"]')?.textContent).toContain('no es de esta oferta 2x1');

    await escribir('#por-codigo-otra-parte', '4082');
    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar-set')?.click();
    await refrescar();
    expect(carrito.agregarEncargo).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: '4082' }),
      expect.objectContaining({ codigo: '4082' }),
    );
  });

  it('D-111: en un SET de combinación pide el código de la otra parte y agrega los dos juntos', async () => {
    await abrir();

    await buscar('4683');
    expect(elemento.querySelector('[data-prueba="aviso-set"]')?.textContent).toContain('$19.50');
    expect(elemento.querySelector('[data-prueba="opciones-set"]')?.textContent).toContain(
      'Delineador Tattoo · Código 5104',
    );
    expect(elemento.querySelector('#por-codigo-agregar')).toBeNull();

    // Un código de la misma parte no completa el SET.
    await escribir('#por-codigo-otra-parte', '5013');
    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar-set')?.click();
    await refrescar();
    expect(elemento.querySelector('[data-prueba="error-otra-parte"]')?.textContent).toContain(
      'El código 5013 no es del otro producto de este SET.',
    );
    expect(carrito.agregarEncargo).not.toHaveBeenCalled();

    await escribir('#por-codigo-otra-parte', '5104');
    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar-set')?.click();
    await refrescar();
    expect(carrito.agregarEncargo).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: '4683' }),
      expect.objectContaining({ codigo: '5104' }),
    );
  });

  it('si no lo encuentra o el texto no es un código, lo explica', async () => {
    await abrir();

    await buscar('99999');
    expect(elemento.querySelector('[data-prueba="codigo-no-encontrado"]')?.textContent).toContain(
      'No encontramos el código 99999 en el catálogo vigente de Yanbal.',
    );

    await buscar('CÓD. 2037');
    expect(elemento.querySelector('[data-prueba="codigo-invalido"]')).not.toBeNull();
    expect(carrito.agregarEncargo).not.toHaveBeenCalled();
  });

  it('sin índice guardado ni conexión pide conectarse; con conexión lo descarga y ya se puede buscar', async () => {
    local.codigos = [];
    await abrir();
    expect(elemento.querySelector('[data-prueba="sin-indice"]')).not.toBeNull();
    expect(elemento.querySelector('#por-codigo-codigo')).toBeNull();

    TestBed.resetTestingModule();
    conectividad = new ConectividadFalsa(true);
    await abrir();
    expect(elemento.querySelector('[data-prueba="sin-indice"]')).toBeNull();
    await buscar('2037');
    expect(elemento.querySelector('[data-prueba="resultado-codigo"]')?.textContent).toContain('Ohm Now Parfum');
  });

  function formularioVisible(): boolean {
    return elemento.querySelector('[aria-expanded]')?.getAttribute('aria-expanded') === 'true';
  }

  it('el estado inicial se decide una vez: espera mientras carga y no se cierra solo al agregar', async () => {
    await abrir(null);
    expect(formularioVisible()).toBe(false);

    fixture.componentRef.setInput('abierto', true);
    fixture.detectChanges();
    expect(formularioVisible()).toBe(true);

    fixture.componentRef.setInput('abierto', false);
    fixture.detectChanges();
    expect(formularioVisible()).toBe(true);
  });
});
