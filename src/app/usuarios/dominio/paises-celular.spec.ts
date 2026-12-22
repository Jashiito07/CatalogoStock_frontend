import { PAISES_CELULAR, separarCelular, unirCelular } from './paises-celular';
import { normalizarTelefono } from './validaciones-usuario';

describe('Países para el celular (D-190)', () => {
  it('Ecuador va primero; cada país tiene nombre en español, código y bandera', () => {
    expect(PAISES_CELULAR[0]).toEqual({ iso: 'EC', nombre: 'Ecuador', codigo: '593', bandera: '🇪🇨' });
    expect(PAISES_CELULAR.slice(1, 4).map((p) => p.nombre)).toEqual(['Estados Unidos y Canadá', 'España', 'Italia']);
    expect(PAISES_CELULAR.length).toBeGreaterThan(200);
    expect(new Set(PAISES_CELULAR.map((p) => p.iso)).size).toBe(PAISES_CELULAR.length);
    expect(PAISES_CELULAR.filter((p) => !/^\d{1,3}$/.test(p.codigo) || p.nombre === p.iso)).toEqual([]);
  });

  it('ningún código es el comienzo de otro, salvo los compartidos', () => {
    const codigos = [...new Set(PAISES_CELULAR.map((p) => p.codigo))];
    expect(codigos.filter((c) => codigos.some((otro) => otro !== c && otro.startsWith(c)))).toEqual([]);
  });

  it.each([
    ['EC', '0991234567', '+593991234567'],
    ['EC', '99 123 4567', '+593991234567'],
    ['ES', '612 345 678', '+34612345678'],
    ['GB', '07400 123456', '+447400123456'],
    ['CI', '0712345678', '+2250712345678'],
    ['EC', '', ''],
  ])('une %s y «%s»', (iso, numero, esperado) => expect(unirCelular(iso, numero)).toBe(esperado));

  it.each([
    ['+593991234567', 'EC', '991234567'],
    ['0034 612 345 678', 'ES', '612345678'],
    ['+13055550123', 'US', '3055550123'],
    ['+1 809 555 0123', 'DO', '8095550123'],
    ['+77011234567', 'KZ', '7011234567'],
    ['+79161234567', 'RU', '9161234567'],
  ])('separa %s', (texto, iso, numero) => expect(separarCelular(texto)).toEqual({ iso, numero }));

  it('separar y unir devuelve el mismo número en todos los países', () => {
    for (const p of PAISES_CELULAR.filter((x) => x.codigo !== '1' && x.iso !== 'KZ')) {
      const internacional = `+${p.codigo}912345678`;
      const partes = separarCelular(internacional);
      expect(partes?.iso).toBe(p.iso);
      expect(unirCelular(p.iso, partes?.numero ?? '')).toBe(internacional);
    }
  });

  it('sin «+» o con un código que no existe no hay país', () => {
    expect(separarCelular('0991234567')).toBeNull();
    expect(separarCelular('+999123456')).toBeNull();
  });

  it.each(['+346123456', '+3461234567890', '+5712345', '+1305555012', '+999123456789'])(
    'rechaza %s: no tiene los números de su país',
    (telefono) => expect(normalizarTelefono(telefono)).toBeNull(),
  );
});
