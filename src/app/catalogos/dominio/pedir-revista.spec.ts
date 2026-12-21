import { Dinero } from '../../compartido/dominio/dinero';
import { CodigoEncargo, ZonaCodigo } from './codigo-encargo';
import {
  ALTO_PILDORA,
  ANCHO_PILDORA,
  PROPORCION_PAGINA,
  recorteCuadrado,
  botonesDePagina,
  centroDelBoton,
  colocarBotones,
  etiquetaEn,
  etiquetaOpcion,
  paginaDeFoto,
  partesDelNombre,
  puntoDelBoton,
  recorteDe,
} from './pedir-revista';

const esFijo = (boton: { opciones: readonly CodigoEncargo[] }) => boton.opciones.some((c) => c.botonFijo === true);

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

  describe('REV2: un solo «Pedir» por producto y sin choques', () => {
    it('D-164: productos distintos llevan cada uno su botón aunque su nombre se parezca (Te Deseo)', () => {
      const botones = botonesDePagina(
        [
          codigo('907', 'Te Deseo Felicidad', zona(10, 80), { pagina: 3 }),
          codigo('905', 'Te Deseo Ilusión', zona(40, 80), { pagina: 3 }),
          codigo('1003', 'Ohm Now Parfum', zona(70, 20), { pagina: 3 }),
        ],
        3,
      );
      expect(botones.map((b) => [b.nombre, b.opciones.length])).toEqual([
        ['Ohm Now Parfum', 1],
        ['Te Deseo Felicidad', 1],
        ['Te Deseo Ilusión', 1],
      ]);
    });

    it('no une productos con distinto precio, con tonos propios, SET o sin nombre', () => {
      const botones = botonesDePagina(
        [
          codigo('1', 'BB Cream Hidratante – Claro', zona(5, 90), { pagina: 100 }),
          codigo('2', 'BB Cream Matificante – Claro', zona(55, 90), { pagina: 100 }),
          codigo('3', 'Crema Total Día', zona(5, 20), { pagina: 100 }),
          codigo('4', 'Crema Total Noche', zona(55, 20), { pagina: 100, precio: Dinero.desdeTexto('25.00') }),
          codigo('5', 'Sin nombre (CÓD. 5)', zona(5, 50), { pagina: 100 }),
          codigo('6', 'Sin nombre (CÓD. 6)', zona(55, 50), { pagina: 100 }),
        ],
        100,
      );
      expect(botones).toHaveLength(6);
    });

    it('el código que se llama como el producto va en el mismo botón y se etiqueta por su código', () => {
      const [boton] = botonesDePagina(
        [codigo('5169', 'Hydra-Lip Labial – Creme Nude', zona(2, 84)), codigo('5164', 'Hydra-Lip Labial', zona(70, 65))],
        61,
      );
      expect(boton?.opciones.map((c) => etiquetaEn(boton, c))).toEqual(['Creme Nude', 'Código 5164']);
    });

    it('D-165: si el nombre no trae la opción, usa el tono de la descripción y quita los asteriscos', () => {
      const botones = botonesDePagina(
        [
          codigo('4892', 'Hydra-Lip Labial Líquido Mate', zona(10, 80), { pagina: 71, descripcion: 'Tono: Malvalate. Cont. 4 g.' }),
          codigo('4890', 'Hydra-Lip Labial Líquido Mate', zona(30, 80), { pagina: 71, descripcion: 'Color: Caramel Nude.' }),
          codigo('5173', 'Hydra-Lip Labial Líquido Mate – Tierra de Rosas***', zona(50, 80), { pagina: 71 }),
          codigo('4977', 'Hydra-Lip Labial Líquido Mate', zona(70, 80), { pagina: 71, descripcion: 'Cont. 4 g.' }),
        ],
        71,
      );
      expect(botones).toHaveLength(1);
      expect(botones[0].opciones.map((c) => etiquetaEn(botones[0], c))).toEqual([
        'Tierra de Rosas',
        'Malvalate',
        'Caramel Nude',
        'Código 4977',
      ]);
    });

    it('dos botones nunca quedan uno encima del otro ni fuera de la página', () => {
      const botones = botonesDePagina(
        [
          codigo('1', 'Aretes Brilia Corto', zona(46, 80), { pagina: 45 }),
          codigo('2', 'Collar Brilia Largo', zona(47, 81), { pagina: 45, precio: Dinero.desdeTexto('38.00') }),
          codigo('3', 'Anillo Brilia', zona(48, 82), { pagina: 45, precio: Dinero.desdeTexto('12.00') }),
          codigo('4', 'Pulsera Brilia', zona(95, 99), { pagina: 45, precio: Dinero.desdeTexto('9.00') }),
        ],
        45,
      );
      const puestos = colocarBotones(botones);
      expect(puestos).toHaveLength(4);
      for (const [i, a] of puestos.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(ANCHO_PILDORA / 2);
        expect(a.x).toBeLessThanOrEqual(100 - ANCHO_PILDORA / 2);
        expect(a.y).toBeLessThanOrEqual(100 - ALTO_PILDORA / 2);
        for (const b of puestos.slice(i + 1)) {
          expect(Math.abs(a.x - b.x) >= ANCHO_PILDORA || Math.abs(a.y - b.y) >= ALTO_PILDORA).toBe(true);
        }
      }
    });

    it('D-167: el botón que el Vendedor fijó se queda donde lo dejó; el otro lo esquiva', () => {
      const botones = botonesDePagina(
        [
          codigo('1', 'Aretes Brilia', zona(46, 80), { pagina: 45 }),
          codigo('2', 'Collar Brilia', zona(47, 81), { pagina: 45, precio: Dinero.desdeTexto('38.00'), botonFijo: true }),
        ],
        45,
      );
      const [aretes, collar] = colocarBotones(botones);
      expect(collar.boton.nombre).toBe('Collar Brilia');
      expect({ x: collar.x, y: collar.y }).toEqual(puntoDelBoton(collar.boton));
      expect({ x: aretes.x, y: aretes.y }).not.toEqual(puntoDelBoton(aretes.boton));
      expect(Math.abs(aretes.x - collar.x) >= ANCHO_PILDORA || Math.abs(aretes.y - collar.y) >= ALTO_PILDORA).toBe(true);
    });
  });

  describe('D-138: botón en todas las páginas donde aparece el código', () => {
    const cielo = codigo('2042', 'Cielo EDL Eau de Parfum', zona(76, 42), {
      pagina: 3,
      ubicaciones: [{ pagina: 7, zona: zona(80, 20), recorte: { x: 30, y: 25, ancho: 60, alto: 50 } }],
    });

    it('aparece en su página principal y también en la otra, con la zona y el recorte de allí', () => {
      expect(botonesDePagina([cielo], 3)).toHaveLength(1);
      const [enLa7] = botonesDePagina([cielo], 7);
      expect(enLa7?.pagina).toBe(7);
      expect(enLa7?.zona).toEqual(zona(80, 20));
      expect(enLa7?.opciones[0]?.recorte).toEqual({ x: 30, y: 25, ancho: 60, alto: 50 });
      expect(enLa7?.opciones[0]?.codigo).toBe('2042');
      expect(botonesDePagina([cielo], 8)).toEqual([]);
    });

    it('D-169: el botón de la otra página queda fijo solo si el Vendedor lo movió allí', () => {
      const fijoEnLa3 = { ...cielo, botonFijo: true };
      expect(esFijo(botonesDePagina([fijoEnLa3], 7)[0]!)).toBe(false);
      const fijoEnLa7 = {
        ...cielo,
        ubicaciones: [{ pagina: 7, zona: zona(80, 20), recorte: null, botonFijo: true as const }],
      };
      expect(esFijo(botonesDePagina([fijoEnLa7], 7)[0]!)).toBe(true);
      expect(esFijo(botonesDePagina([fijoEnLa7], 3)[0]!)).toBe(false);
    });

    it('D-169: la bolsa de regalo usa en todas las páginas la foto de su página principal', () => {
      const fotoLa3 = { x: 70, y: 30, ancho: 28, alto: 20 };
      const fotoLa9 = { x: 37, y: 34, ancho: 62, alto: 46 };
      const bolsa = codigo('60121', 'Bolsa de Regalo', zona(65, 52), {
        pagina: 3,
        recorte: fotoLa3,
        ubicaciones: [{ pagina: 9, zona: zona(43, 83), recorte: fotoLa9 }],
      });
      const [enLa9] = botonesDePagina([bolsa], 9);
      // El botón sigue en su sitio de la página 9; la foto de la ficha sale de la página 3.
      expect(puntoDelBoton(enLa9!)).toEqual({ x: 37 + 62 / 2, y: 34 + 46 * 0.42 });
      expect(paginaDeFoto(enLa9!)).toBe(3);
      expect(recorteDe(enLa9!)).toEqual(fotoLa3);
      expect(recorteDe(enLa9!, enLa9!.opciones[0])).toEqual(fotoLa3);
      const [enLa3] = botonesDePagina([bolsa], 3);
      expect(paginaDeFoto(enLa3!)).toBe(3);
      expect(recorteDe(enLa3!)).toEqual(fotoLa3);
      // Los demás productos repetidos siguen con la foto de la página donde se ven.
      const [cieloEnLa7] = botonesDePagina([cielo], 7);
      expect(paginaDeFoto(cieloEnLa7!)).toBe(7);
      expect(recorteDe(cieloEnLa7!)).toEqual({ x: 30, y: 25, ancho: 60, alto: 50 });
    });
  });

  describe('REV2: puntoDelBoton (el botón va sobre la foto del producto)', () => {
    it('con recorte de foto, va arriba y al centro de la foto', () => {
      const [boton] = botonesDePagina(
        [codigo('1', 'Colonia', zona(70, 80), { recorte: { x: 20, y: 30, ancho: 40, alto: 50 } })],
        61,
      );
      // x: 20 + 40 / 2 = 40; y: 30 + 50 × 0.42 = 51.
      expect(puntoDelBoton(boton)).toEqual({ x: 40, y: 51 });
      expect(colocarBotones([boton])[0]).toMatchObject({ x: 40, y: 51 });
    });

    it('sin recorte, va en el centro de donde está impreso el código', () => {
      const [boton] = botonesDePagina([codigo('1', 'Colonia', zona(70, 80))], 61);
      expect(puntoDelBoton(boton)).toEqual(centroDelBoton(boton.zona));
    });
  });
});

describe('D-160: la foto de la ficha en un cuadro parejo', () => {
  it('un producto alto (un tubo) suma fondo a los lados: se ve entero y centrado', () => {
    const tubo = { x: 37, y: 30, ancho: 13, alto: 28 };
    const cuadro = recorteCuadrado(tubo);
    expect((cuadro.ancho * PROPORCION_PAGINA) / cuadro.alto).toBeCloseTo(1, 5);
    expect(cuadro.alto).toBe(28);
    expect(cuadro.x).toBeLessThan(tubo.x);
    expect(cuadro.x + cuadro.ancho).toBeGreaterThan(tubo.x + tubo.ancho);
  });

  it('nunca se sale de la página', () => {
    const borde = recorteCuadrado({ x: 0, y: 90, ancho: 60, alto: 10 });
    expect(borde.y + borde.alto).toBeLessThanOrEqual(100);
    expect(borde.y).toBeGreaterThanOrEqual(0);
  });
});

