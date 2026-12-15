import { TestBed } from '@angular/core/testing';

import { CompartirPaginaCapacitor, PLUGINS_COMPARTIR, PluginsCompartir } from './compartir-pagina.capacitor';

const PNG = 'blob:pagina-7';

function crear(parcial: Partial<PluginsCompartir>) {
  const plugins: PluginsCompartir = {
    nativo: false,
    archivos: { writeFile: vi.fn(async () => ({ uri: 'file:///cache/compartir/p.jpg' })) },
    compartir: { share: vi.fn(async () => ({})) },
    aJpeg: vi.fn(async () => new Blob(['jpeg'], { type: 'image/jpeg' })),
    navegador: { puedeCompartir: () => false, compartir: vi.fn(async () => undefined), abrir: vi.fn() },
    ...parcial,
  };
  TestBed.configureTestingModule({ providers: [{ provide: PLUGINS_COMPARTIR, useValue: plugins }] });
  return { plugins, compartir: TestBed.inject(CompartirPaginaCapacitor) };
}

describe('CompartirPaginaCapacitor (D-140)', () => {
  it('en el celular guarda la página como JPEG en la caché y abre el menú de compartir', async () => {
    const { plugins, compartir } = crear({ nativo: true });
    expect(await compartir.compartir(PNG, 'Pág. 7', 'catalogo-pagina-7.jpg')).toBe(true);
    expect(plugins.archivos.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'compartir/catalogo-pagina-7.jpg', recursive: true }),
    );
    expect(plugins.compartir.share).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Pág. 7', files: ['file:///cache/compartir/p.jpg'] }),
    );
  });

  it('si el Cliente cancela, no es un error', async () => {
    const { compartir } = crear({ nativo: true, compartir: { share: vi.fn(async () => Promise.reject(new Error('Share canceled'))) } });
    expect(await compartir.compartir(PNG, 'Pág. 7', 'p.jpg')).toBe(false);
  });

  it('en un navegador sin compartir archivos abre WhatsApp solo con el texto', async () => {
    const { plugins, compartir } = crear({});
    expect(await compartir.compartir(PNG, 'Pág. 7 · CÓD. 2042', 'p.jpg')).toBe(false);
    expect(plugins.navegador.abrir).toHaveBeenCalledWith('https://wa.me/?text=P%C3%A1g.%207%20%C2%B7%20C%C3%93D.%202042');
  });
});
