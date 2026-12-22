import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../../compartido/compartido.providers';
import { fotoValida } from '../../dominio/codigo-encargo';
import { FotoRecorteComponent } from './foto-recorte.component';

const FOTO = '/api/v1/imagenes/0b7e2a7c-0f0e-4d0a-9b3e-000000000001.webp';

describe('Foto propia del producto en el cuadro de «Pedir» (D-187)', () => {
  function crear(propia: string | null) {
    TestBed.configureTestingModule({
      imports: [FotoRecorteComponent],
      providers: [{ provide: URL_API, useValue: 'https://api.prueba/api/v1' }],
    });
    const fixture = TestBed.createComponent(FotoRecorteComponent);
    fixture.componentRef.setInput('recorte', { x: 10, y: 10, ancho: 30, alto: 30 });
    fixture.componentRef.setInput('imagen', 'blob:pagina');
    fixture.componentRef.setInput('propia', propia);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    return { fixture, elemento, foto: () => elemento.querySelector('img') };
  }

  it('sin foto propia muestra el recorte de la página, como antes', () => {
    const { elemento, foto } = crear(null);
    expect(foto()).toBeNull();
    expect(elemento.style.backgroundImage).toContain('blob:pagina');
  });

  it('con foto propia muestra esa; si no carga (sin conexión), vuelve el recorte', () => {
    const { fixture, elemento, foto } = crear(FOTO);
    expect(foto()?.getAttribute('src')).toBe(`https://api.prueba${FOTO}`);
    expect(elemento.style.backgroundImage).toBe('none');
    foto()?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(foto()).toBeNull();
    expect(elemento.style.backgroundImage).toContain('blob:pagina');
  });

  it('solo acepta fotos de nuestra API', () => {
    expect(fotoValida(FOTO)).toBe(FOTO);
    for (const mala of ['https://otro.sitio/x.webp', '//otro/x.webp', `${FOTO}?a=1`, '/api/v1/imagenes/../x.webp', 3, null]) {
      expect(fotoValida(mala)).toBeNull();
    }
  });
});
