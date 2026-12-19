import { producto } from '../pruebas/datos-de-prueba';
import {
  claveDeBusqueda,
  fotosPrincipales,
  nombreArchivoFoto,
  textoActualizado,
  textoBuscable,
} from './catalogo-local';

const AHORA = new Date('2026-12-03T15:00:00Z');
const hace = (ms: number) => new Date(AHORA.getTime() - ms).toISOString();

describe('Catálogo sin conexión: dominio (F4)', () => {
  it('la clave de búsqueda quita tildes, mayúsculas y espacios repetidos (como el servidor)', () => {
    expect(claveDeBusqueda('  Crema   ÉSIKA ')).toBe('crema esika');
    expect(textoBuscable({ nombre: 'Labial', descripcion: 'Rojo Pasión' })).toBe('labial rojo pasion');
  });

  it('D-81: «Actualizado hace X» en minutos, horas y días', () => {
    expect(textoActualizado(null, AHORA)).toBeNull();
    expect(textoActualizado('no es fecha', AHORA)).toBeNull();
    expect(textoActualizado(hace(10_000), AHORA)).toBe('Actualizado hace un momento');
    expect(textoActualizado(hace(5 * 60_000), AHORA)).toBe('Actualizado hace 5 min');
    expect(textoActualizado(hace(60 * 60_000), AHORA)).toBe('Actualizado hace 1 hora');
    expect(textoActualizado(hace(3 * 60 * 60_000), AHORA)).toBe('Actualizado hace 3 horas');
    expect(textoActualizado(hace(2 * 24 * 60 * 60_000), AHORA)).toBe('Actualizado hace 2 días');
  });

  it('solo acepta nombres de foto del servidor (nunca rutas)', () => {
    const uuid = '0f0e0d0c-0b0a-4908-8706-050403020100';
    expect(nombreArchivoFoto(`http://api/api/v1/imagenes/${uuid}-m.jpg`)).toBe(`${uuid}-m.jpg`);
    expect(nombreArchivoFoto(`http://api/api/v1/imagenes/${uuid}.webp?v=1`)).toBe(`${uuid}.webp`);
    expect(nombreArchivoFoto('http://api/../../secreto.jpg')).toBeNull();
    expect(nombreArchivoFoto('http://api/imagen.exe')).toBeNull();
  });

  it('las fotos principales: miniatura y detalle, sin repetir', () => {
    const conFoto = producto('p1', 'Crema', '1.00', { urlImagen: 'http://api/a.jpg' });
    const sinFoto = producto('p2', 'Labial', '1.00');
    expect(fotosPrincipales([conFoto, sinFoto, conFoto])).toEqual({
      miniaturas: ['http://api/a-m.jpg'],
      detalles: ['http://api/a.jpg'],
    });
  });
});
