import { asegurarBaseCifrada, SqliteCifrable } from './cifrado-base-datos';

/** Complemento simulado: recuerda la clave y si la base existe y está cifrada. */
class SqliteFalso {
  clave: string | null = null;
  base: 'no-existe' | 'plana' | 'cifrada' = 'no-existe';
  /** Lo que hace el complemento al abrir en modo `encryption`. */
  alCifrar: () => void = () => (this.base = 'cifrada');
  readonly modos: string[] = [];
  cerradas = 0;

  isSecretStored = async () => ({ result: this.clave !== null });
  setEncryptionSecret = async (clave: string) => {
    if (this.clave !== null) throw new Error('a passphrase has already been set');
    this.clave = clave;
  };
  isDatabase = async () => ({ result: this.base !== 'no-existe' });
  isDatabaseEncrypted = async () => ({ result: this.base === 'cifrada' });
  createConnection = async (_nombre: string, _cifrada: boolean, modo: string) => {
    this.modos.push(modo);
    return { open: async () => this.alCifrar() };
  };
  closeConnection = async () => {
    this.cerradas++;
  };
}

const asegurar = (falso: SqliteFalso) =>
  asegurarBaseCifrada(falso as unknown as SqliteCifrable, 'catalogostock');

function baseQueNoSePuedeCifrar(): SqliteFalso {
  const falso = new SqliteFalso();
  falso.base = 'plana';
  falso.alCifrar = () => {
    throw new Error('sin espacio');
  };
  return falso;
}

describe('Cifrado de la base local en Android (D-204, APP-04)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('instalación nueva: crea una clave de 256 bits y la base nace cifrada', async () => {
    const falso = new SqliteFalso();

    expect(await asegurar(falso)).toBe(true);

    expect(falso.clave).toMatch(/^[0-9a-f]{64}$/);
    expect(falso.modos).toEqual([]);
  });

  it('cada celular tiene su propia clave', async () => {
    const [uno, otro] = [new SqliteFalso(), new SqliteFalso()];
    await asegurar(uno);
    await asegurar(otro);
    expect(uno.clave).not.toBe(otro.clave);
  });

  it('al actualizar desde una versión sin cifrar, la cifra una sola vez y cierra esa conexión', async () => {
    const falso = new SqliteFalso();
    falso.base = 'plana';

    expect(await asegurar(falso)).toBe(true);
    expect(await asegurar(falso)).toBe(true);

    expect(falso.modos).toEqual(['encryption']);
    expect(falso.cerradas).toBe(1);
  });

  it('si no se puede cifrar, sigue sin cifrar para no perder el carrito y no muestra la clave', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const falso = baseQueNoSePuedeCifrar();

    expect(await asegurar(falso)).toBe(false);

    expect(falso.cerradas).toBe(1);
    expect(aviso).toHaveBeenCalledOnce();
    expect(aviso.mock.calls.flat().map(String).join(' ')).not.toContain(falso.clave);
  });
});
