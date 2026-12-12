import { Dinero } from '../../compartido/dominio/dinero';
import { CodigoEncargo, ZonaCodigo } from './codigo-encargo';
import { botonesDePagina, centroDelBoton, etiquetaOpcion, partesDelNombre } from './pedir-revista';

function codigo(
  cod: string,
  nombre: string,
  zona: ZonaCodigo | null,
  extra: Partial<CodigoEncargo> = {},
): CodigoEncargo {
  return {
    catalogoId: 'cat',
    catalogoNombre: 'Campaña 12',
    marcaId: 'm-yanbal',
    marcaNombre: 'Yanbal',
    codigo: cod,
    nombre,
    precio: Dinero.desdeTexto('19.50'),
    precioNormal: Dinero.desdeTexto('39.00'),
    pagina: 61,
    dosPorUno: false,
    combinacion: null,
    zona,
    ...extra,
  };
}

const zona = (x: number, y: number): ZonaCodigo => ({ x, y, ancho: 8, alto: 2.5 });

describe('Botones «Pedir» de la revista (D-119, parte D)', () => {
  describe('partesDelNombre', () => {
    it('separa el producto de su opción (Yanbal con «–», Leonisa con «·»)', () => {
      expect(partesDelNombre('Base en Polvo – Tono 1')).toEqual({ producto: 'Base en Polvo', opcion: 'Tono 1' });
      expect(partesDelNombre('Brasier Strapless · Copa B · Blanco · Talla M')).toEqual({
        producto: 'Brasier Strapless',
        opcion: 'Copa B · Blanco · Talla M',
      });
    });

    it('un nombre sin opción se queda entero', () => {
      expect(partesDelNombre('Ohm Now Parfum')).toEqual({ producto: 'Ohm Now Parfum', opcion: null });
      expect(partesDelNombre('Anti-edad Crema')).toEqual({ producto: 'Anti-edad Crema', opcion: null });
    });

    it('la etiqueta de la opción es la opción o, si no hay, el nombre', () => {
      expect(etiquetaOpcion(codigo('6232', 'Base en Polvo – Tono 1', null))).toBe('Tono 1');
      expect(etiquetaOpcion(codigo('2037', 'Ohm Now Parfum', null))).toBe('Ohm Now Parfum');
    });
  });

  describe('botonesDePagina', () => {
    it('junta los tonos del mismo producto y precio en un botón, en el orden impreso', () => {
      const codigos = [
        codigo('6234', 'Base en Polvo – Tono 3', zona(40, 93.9)),
        codigo('6232', 'Base en Polvo – Tono 1', zona(10, 93.9)),
        codigo('6233', 'Base en Polvo – Tono 2', zona(23, 93.9)),
      ];

      const [boton, ...resto] = botonesDePagina(codigos, 61);

      expect(resto).toHaveLength(0);
      expect(boton?.id).toBe('61:6232');
      expect(boton?.nombre).toBe('Base en Polvo');
      expect(boton?.opciones.map((c) => c.codigo)).toEqual(['6232', '6233', '6234']);
      // La zona del botón abarca la de los tres tonos.
      expect(boton?.zona).toEqual({ x: 10, y: 93.9, ancho: 38, alto: 2.5 });
    });

    it('productos distintos, o el mismo nombre con otro precio, van en botones distintos', () => {
      const codigos = [
        codigo('6423', 'Beige Universal', zona(10, 38)),
        codigo('6422', 'Destello Universal', zona(10, 45)),
        codigo('7001', 'Labial – Rojo', zona(50, 20)),
        codigo('7002', 'Labial – Rosa', zona(60, 20), { precio: Dinero.desdeTexto('21.00') }),
      ];

      const botones = botonesDePagina(codigos, 61);

      expect(botones.map((b) => b.id)).toEqual(['61:7001', '61:7002', '61:6423', '61:6422']);
    });

    it('D-111: las dos partes de un SET de combinación no se mezclan en un botón', () => {
      const codigos = [
        codigo('4683', 'Rímel – Negro', zona(10, 50), { combinacion: { grupo: 'p61-1', parte: 1 } }),
        codigo('4684', 'Rímel – Café', zona(20, 50), { combinacion: { grupo: 'p61-1', parte: 1 } }),
        codigo('4690', 'Rímel – Delineador', zona(30, 50), { combinacion: { grupo: 'p61-1', parte: 2 } }),
      ];

      const botones = botonesDePagina(codigos, 61);

      expect(botones.map((b) => b.opciones.map((c) => c.codigo))).toEqual([['4683', '4684'], ['4690']]);
    });

    it('solo la página pedida y solo los códigos con zona (los demás se piden por código)', () => {
      const codigos = [
        codigo('1', 'Uno', zona(10, 10)),
        codigo('2', 'Dos', null),
        codigo('3', 'Tres', zona(10, 10), { pagina: 62 }),
      ];

      expect(botonesDePagina(codigos, 61).map((b) => b.id)).toEqual(['61:1']);
      expect(botonesDePagina(codigos, 63)).toEqual([]);
    });
  });

  describe('centroDelBoton', () => {
    it('va en medio de la zona', () => {
      expect(centroDelBoton({ x: 10, y: 40, ancho: 20, alto: 4 })).toEqual({ x: 20, y: 42 });
    });

    it('no se sale de la página aunque la zona esté en el borde', () => {
      expect(centroDelBoton({ x: 0, y: 98, ancho: 4, alto: 2 })).toEqual({ x: 6, y: 97 });
      expect(centroDelBoton({ x: 97, y: 0, ancho: 3, alto: 1 })).toEqual({ x: 94, y: 3 });
    });
  });
});
