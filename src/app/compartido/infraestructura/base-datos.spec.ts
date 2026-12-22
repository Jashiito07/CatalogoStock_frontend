import { BaseDatosSqlite, TIEMPO_LIMITE_INICIO_MS } from './base-datos';
import { ErrorTiempoAgotado } from './tiempo-limite';

/** Sustituye la apertura real por una controlada desde la prueba. */
class BaseDatosConAperturaSimulada extends BaseDatosSqlite {
  readonly aperturas: (() => Promise<void>)[] = [];
  intentos = 0;

  protected override abrirYMigrar(): Promise<void> {
    const apertura = this.aperturas[this.intentos] ?? (() => Promise.resolve());
    this.intentos++;
    return apertura();
  }
}

const colgada = (): Promise<void> => new Promise<void>(() => undefined);

describe('BaseDatosSqlite: inicialización con tiempo límite (RNF-06)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('si SQLite no arranca (promesa colgada), iniciar() se rechaza con un error claro al vencer el límite', async () => {
    const base = new BaseDatosConAperturaSimulada();
    base.aperturas.push(colgada);
    let error: unknown = null;
    base.iniciar().catch((e: unknown) => (error = e));

    await vi.advanceTimersByTimeAsync(TIEMPO_LIMITE_INICIO_MS - 1);
    expect(error).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(error).toBeInstanceOf(ErrorTiempoAgotado);
    expect((error as Error).message).toBe('La base de datos local no respondió a tiempo.');
  });

  it('las operaciones también fallan en vez de quedar esperando para siempre', async () => {
    const base = new BaseDatosConAperturaSimulada();
    base.aperturas.push(colgada);
    let error: unknown = null;
    base.consultar('SELECT 1').catch((e: unknown) => (error = e));

    await vi.advanceTimersByTimeAsync(TIEMPO_LIMITE_INICIO_MS);

    expect(error).toBeInstanceOf(ErrorTiempoAgotado);
  });

  it('tras el tiempo agotado permite reintentar la apertura', async () => {
    const base = new BaseDatosConAperturaSimulada();
    base.aperturas.push(colgada, () => Promise.resolve());
    const primera = base.iniciar().catch(() => 'rechazada');
    await vi.advanceTimersByTimeAsync(TIEMPO_LIMITE_INICIO_MS);
    expect(await primera).toBe('rechazada');

    await expect(base.iniciar()).resolves.toBeUndefined();
    expect(base.intentos).toBe(2);
  });

  it('una apertura correcta se hace una sola vez', async () => {
    const base = new BaseDatosConAperturaSimulada();

    await base.iniciar();
    await base.iniciar();

    expect(base.intentos).toBe(1);
  });
});

/** Conexión que, como el navegador, rechaza una transacción si hay otra abierta. */
class ConexionQueChoca {
  readonly hechas: string[] = [];
  private abierta = false;

  async executeSet(lote: readonly { statement: string }[]): Promise<object> {
    if (this.abierta) throw new Error('cannot start a transaction within a transaction');
    this.abierta = true;
    await Promise.resolve();
    this.abierta = false;
    if (lote[0].statement === 'MAL') throw new Error('sentencia inválida');
    this.hechas.push(lote[0].statement);
    return {};
  }
}

class BaseDatosConConexion extends BaseDatosSqlite {
  constructor(private readonly falsa: ConexionQueChoca) {
    super();
  }

  protected override abrirYMigrar(): Promise<void> {
    Object.assign(this, { conexion: this.falsa, esWeb: false });
    return Promise.resolve();
  }
}

describe('BaseDatosSqlite: escrituras a la vez (D-181)', () => {
  it('van de una en una y ninguna se pierde', async () => {
    const conexion = new ConexionQueChoca();
    const base = new BaseDatosConConexion(conexion);

    await Promise.all(['A', 'B', 'C'].map((sql) => base.ejecutarTransaccion([{ sql }])));

    expect(conexion.hechas).toEqual(['A', 'B', 'C']);
  });

  it('si una falla, avisa a quien la pidió y las demás se hacen igual', async () => {
    const conexion = new ConexionQueChoca();
    const base = new BaseDatosConConexion(conexion);

    const [mala, buena] = await Promise.allSettled([
      base.ejecutarTransaccion([{ sql: 'MAL' }]),
      base.ejecutarTransaccion([{ sql: 'B' }]),
    ]);

    expect(mala.status).toBe('rejected');
    expect(buena.status).toBe('fulfilled');
    expect(conexion.hechas).toEqual(['B']);
  });
});
