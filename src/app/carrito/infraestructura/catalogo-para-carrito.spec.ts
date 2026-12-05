import { Dinero } from '../../compartido/dominio/dinero';
import { FotosLocales } from '../../productos/aplicacion/puertos/catalogo-local.puerto';
import { Producto } from '../../productos/dominio/producto';
import { CatalogoLocalEnMemoria } from '../../productos/pruebas/datos-de-prueba';
import { CatalogoParaCarritoLocal } from './catalogo-para-carrito';

function producto(id: string, precio: string): Producto {
  return {
    id,
    nombre: `Producto ${id}`,
    marca: {
      id: 'm1',
      nombre: 'Yanbal',
      color: '#FC5823',
      colorAcento: null,
      textoSobreColor: '#1E293B',
      textoSobreAcento: null,
    },
    precio: Dinero.desdeTexto(precio),
    descripcion: '',
    disponibilidad: 'DISPONIBLE',
    imagenes: [
      { id: 'i1', url: `https://api.test/i/${id}.webp`, urlMiniatura: `https://api.test/m/${id}.webp`, orden: 1, principal: true },
    ],
  } as Producto;
}

describe('CatalogoParaCarritoLocal (D-86, D-80)', () => {
  it('busca en el catálogo guardado, da el precio actual y la miniatura guardada en el celular', async () => {
    const catalogo = new CatalogoLocalEnMemoria();
    await catalogo.reemplazar({ marcas: [], productos: [producto('a', '10.00'), producto('b', '3.00')], actualizadoEn: 'x' });
    const fotos: FotosLocales = {
      guardaEnDispositivo: true,
      guardar: async () => undefined,
      resolver: async () => new Map([['https://api.test/m/a.webp', 'capacitor://local/a.webp']]),
      conservarSolo: async () => undefined,
    };

    const encontrados = await new CatalogoParaCarritoLocal(catalogo, fotos).buscar(['a', 'zz', 'a']);

    expect([...encontrados.keys()]).toEqual(['a']);
    expect(encontrados.get('a')).toMatchObject({
      imagenUrl: 'capacitor://local/a.webp',
      copia: { productoId: 'a', nombre: 'Producto a', marcaId: 'm1', marcaNombre: 'Yanbal' },
    });
    expect(encontrados.get('a')?.precio.aTexto()).toBe('10.00');
  });
});
