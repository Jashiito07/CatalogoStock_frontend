import { medidasReducidas, necesitaReduccion, nombreConExtension } from './reducir-imagen';

describe('reducir imagen (D-146)', () => {
  it('reduce al lado mayor sin deformar y nunca agranda', () => {
    expect(medidasReducidas(4800, 3600, 2400)).toEqual({ ancho: 2400, alto: 1800 });
    expect(medidasReducidas(1000, 2000, 2400)).toEqual({ ancho: 1000, alto: 2000 });
  });

  it('solo reduce fotos que pasan del límite; un PDF nunca', () => {
    const limite = 5 * 1024 * 1024;
    expect(necesitaReduccion('image/png', limite + 1, limite)).toBe(true);
    expect(necesitaReduccion('image/jpeg', 1000, limite)).toBe(false);
    expect(necesitaReduccion('application/pdf', limite * 2, limite)).toBe(false);
  });

  it('cambia la extensión del nombre', () => {
    expect(nombreConExtension('captura.png', 'jpg')).toBe('captura.jpg');
  });
});
