import { Dinero } from '../../../compartido/dominio/dinero';
import { ConectividadFalsa } from '../../../usuarios/pruebas/dobles';
import { normalizarCodigo, Producto } from '../../dominio/producto';
import { CatalogoLocalEnMemoria } from '../../pruebas/datos-de-prueba';
import { FotosLocales } from '../puertos/catalogo-local.puerto';
import { BuscarPorCodigo } from './buscar-por-codigo.caso-uso';

function producto(id: string, marcaId: string, codigo: string | null): Producto {
  return {
    id,
    nombre: `Producto ${id}`,
    marca: { id: marcaId, nombre: marcaId, color: '#FC5823', colorAcento: null, textoSobreColor: '#1E293B', textoSobreAcento: null },
    precio: Dinero.desdeTexto('32.90'),
    descripcion: '',
    disponibilidad: 'DISPONIBLE',
    imagenes: [],
    codigo,
  } as Producto;
}

const sinFotos: FotosLocales = {
  guardaEnDispositivo: false,
  guardar: async () => undefined,
  resolver: async () => new Map(),
  conservarSolo: async () => undefined,
};

async function preparar() {
  const catalogo = new CatalogoLocalEnMemoria();
  await catalogo.reemplazar({
    marcas: [],
    productos: [producto('ccori', 'yanbal', '12345'), producto('labial', 'avon', '12345'), producto('sin', 'yanbal', null)],
    actualizadoEn: '2026-12-05',
  });
  return new BuscarPorCodigo(catalogo, sinFotos, new ConectividadFalsa(false));
}

describe('D-90: agregar por código', () => {
  it('normalizarCodigo quita espacios y pasa a mayúsculas', () => {
    expect(normalizarCodigo(' 12 345 ')).toBe('12345');
    expect(normalizarCodigo('ab-12')).toBe('AB-12');
    expect(normalizarCodigo(null)).toBe('');
  });

  it('encuentra «12 345» como 12345 solo en la marca elegida, sin conexión', async () => {
    const buscar = await preparar();
    expect((await buscar.ejecutar('yanbal', '12 345'))?.id).toBe('ccori');
    expect((await buscar.ejecutar('avon', '12345'))?.id).toBe('labial');
  });

  it('un código de otra marca, inexistente o vacío → null (no cambia de marca)', async () => {
    const buscar = await preparar();
    expect(await buscar.ejecutar('natura', '12345')).toBeNull();
    expect(await buscar.ejecutar('yanbal', '99999')).toBeNull();
    expect(await buscar.ejecutar('yanbal', '   ')).toBeNull();
    expect(await buscar.ejecutar('', '12345')).toBeNull();
  });
});
