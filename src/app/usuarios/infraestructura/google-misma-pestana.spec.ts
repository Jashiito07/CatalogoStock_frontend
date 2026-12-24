import { NavegadorGoogle, recogerRetornoGoogle, salirHaciaGoogle, sigueVigente } from './google-misma-pestana';

const ORIGEN = 'https://catalogostock.app';

function crearAlmacen() {
  const datos = new Map<string, string>();
  return {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => void datos.set(clave, valor),
    removeItem: (clave: string) => void datos.delete(clave),
  };
}

function idTokenCon(datos: object): string {
  return `cabecera.${btoa(JSON.stringify(datos)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}.firma`;
}

describe('Google en la misma pestaña (D-207)', () => {
  let almacen: ReturnType<typeof crearAlmacen>;

  function salir(ruta = '/ingreso'): URLSearchParams {
    let destino = '';
    const navegador: NavegadorGoogle = {
      almacen,
      rutaActual: () => ruta,
      ir: (url) => (destino = url),
      alVolverAtras: () => undefined,
    };
    salirHaciaGoogle(navegador, 'id-web', ORIGEN);
    expect(destino.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')).toBe(true);
    return new URL(destino).searchParams;
  }

  function volver(hash: string) {
    const replaceState = vi.fn();
    const retorno = recogerRetornoGoogle(
      { location: { hash }, history: { replaceState }, sessionStorage: almacen } as unknown as Window,
      1000,
    );
    return { retorno, direccion: replaceState.mock.calls[0]?.[2] as string | undefined };
  }

  beforeEach(() => {
    almacen = crearAlmacen();
  });

  it('pide solo el ID token y vuelve a la raíz, la dirección registrada en Google Cloud', () => {
    const pedido = salir();
    expect(pedido.get('client_id')).toBe('id-web');
    expect(pedido.get('redirect_uri')).toBe(`${ORIGEN}/`);
    expect(pedido.get('response_type')).toBe('id_token');
    expect(pedido.get('state')).not.toBe(pedido.get('nonce'));
  });

  it('al volver entrega el token, lo quita de la dirección y regresa a la pantalla de salida', () => {
    const pedido = salir('/registro');
    const idToken = idTokenCon({ nonce: pedido.get('nonce'), name: '???>>>' });
    expect(volver(`#state=${pedido.get('state')}&id_token=${idToken}`)).toEqual({
      retorno: { tipo: 'token', idToken, recibidoEn: 1000 },
      direccion: '/registro',
    });
  });

  it('una respuesta que no salió de esta pestaña, o repetida, se descarta y se limpia', () => {
    const idToken = idTokenCon({ nonce: 'x' });
    expect(volver(`#state=ajeno&id_token=${idToken}`)).toEqual({ retorno: null, direccion: '/' });
    const pedido = salir();
    expect(volver(`#state=otro&id_token=${idToken}`)).toEqual({ retorno: null, direccion: '/' });
    expect(volver(`#state=${pedido.get('state')}&id_token=${idToken}`).retorno).toBeNull();
  });

  it('un token de otro intento (nonce distinto) o ilegible es un error', () => {
    for (const idToken of [idTokenCon({ nonce: 'otro' }), 'ilegible']) {
      const pedido = salir();
      expect(volver(`#state=${pedido.get('state')}&id_token=${idToken}`).retorno?.tipo).toBe('error');
    }
  });

  it('distingue «cancelado» de otros errores de Google', () => {
    expect(volver(`#error=access_denied&state=${salir().get('state')}`).retorno?.tipo).toBe('cancelado');
    expect(volver(`#error=server_error&state=${salir().get('state')}`).retorno).toMatchObject({
      tipo: 'error',
      detalle: 'Google respondió: server_error',
    });
  });

  it('sin respuesta de Google no toca la dirección', () => {
    expect(volver('')).toEqual({ retorno: null, direccion: undefined });
  });

  it('el resultado vale un minuto', () => {
    const retorno = { tipo: 'cancelado', recibidoEn: 1000 } as const;
    expect(sigueVigente(retorno, 60_999)).toBe(true);
    expect(sigueVigente(retorno, 61_000)).toBe(false);
  });
});
