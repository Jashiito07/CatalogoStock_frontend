import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Dinero } from '../../compartido/dominio/dinero';
import { BuscarPorCodigo } from '../../productos/aplicacion/casos-uso/buscar-por-codigo.caso-uso';
import { Producto } from '../../productos/dominio/producto';
import { accionesFalsas } from '../pruebas/dobles';
import { AccionesProducto } from './acciones-producto';
import { AgregarPorCodigoComponent } from './agregar-por-codigo.component';

const esperar = () => new Promise((resolver) => setTimeout(resolver, 0));
const MARCA = { id: 'yanbal', nombre: 'Yanbal', color: '#FC5823', colorAcento: null, textoSobreColor: '#1E293B', textoSobreAcento: null, activa: true, orden: 0 };
const CCORI = {
  id: 'ccori',
  nombre: 'Ccori Rosa, perfume 50 ml',
  marca: MARCA,
  precio: Dinero.desdeTexto('32.90'),
  descripcion: '',
  disponibilidad: 'DISPONIBLE',
  imagenes: [],
  codigo: '12345',
} as unknown as Producto;

describe('AgregarPorCodigoComponent (D-90)', () => {
  let ejecutar: ReturnType<typeof vi.fn>;
  let acciones: ReturnType<typeof accionesFalsas>;
  let fixture: ComponentFixture<AgregarPorCodigoComponent>;
  let elemento: HTMLElement;

  async function abrir(marcas = [MARCA], abierto: boolean | null = true): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: BuscarPorCodigo, useValue: { marcas: vi.fn(async () => marcas), ejecutar } },
        { provide: AccionesProducto, useValue: acciones },
      ],
    });
    fixture = TestBed.createComponent(AgregarPorCodigoComponent);
    fixture.componentRef.setInput('abierto', abierto);
    elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await esperar();
    fixture.detectChanges();
  }

  async function buscar(codigo: string): Promise<void> {
    const campo = elemento.querySelector<HTMLInputElement>('#por-codigo-codigo');
    if (!campo) throw new Error('No existe el campo del código');
    campo.value = codigo;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await esperar();
    await esperar();
    fixture.detectChanges();
  }

  beforeEach(() => {
    ejecutar = vi.fn(async () => CCORI);
    acciones = accionesFalsas();
  });

  it('con una sola marca la elige sola; muestra el producto para confirmarlo y lo agrega', async () => {
    await abrir();

    await buscar('12 345');

    expect(ejecutar).toHaveBeenCalledWith('yanbal', '12345');
    const resultado = elemento.querySelector('[data-prueba="resultado-codigo"]');
    expect(resultado?.textContent).toContain('Yanbal · Código 12345');
    expect(resultado?.textContent).toContain('Ccori Rosa, perfume 50 ml');
    expect(resultado?.textContent).toContain('$32.90');
    expect(resultado?.textContent).toContain('¿Es este el producto que buscas?');

    elemento.querySelector<HTMLButtonElement>('#por-codigo-agregar')?.click();
    await esperar();
    expect(acciones.agregar).toHaveBeenCalledWith('ccori');
  });

  it('si no lo encuentra, lo explica con la marca y el código', async () => {
    ejecutar.mockResolvedValue(null);
    await abrir();

    await buscar('99999');

    expect(elemento.querySelector('[data-prueba="codigo-no-encontrado"]')?.textContent).toContain(
      'No encontramos el código 99999 en Yanbal.',
    );
    expect(acciones.agregar).not.toHaveBeenCalled();
  });

  it('sin catálogo descargado pide conectarse para descargarlo', async () => {
    await abrir([]);
    expect(elemento.textContent).toContain('Aún no hay un catálogo descargado.');
    expect(elemento.querySelector('#por-codigo-codigo')).toBeNull();
  });

  function formularioVisible(): boolean {
    return elemento.querySelector('[aria-expanded]')?.getAttribute('aria-expanded') === 'true';
  }

  it('el estado inicial se decide una vez: espera mientras carga y no se cierra solo al agregar', async () => {
    await abrir([MARCA], null);
    expect(formularioVisible()).toBe(false);

    fixture.componentRef.setInput('abierto', true);
    fixture.detectChanges();
    expect(formularioVisible()).toBe(true);

    // Al agregar el primer producto el carrito deja de estar vacío: el panel sigue abierto.
    fixture.componentRef.setInput('abierto', false);
    fixture.detectChanges();
    expect(formularioVisible()).toBe(true);
  });
});
