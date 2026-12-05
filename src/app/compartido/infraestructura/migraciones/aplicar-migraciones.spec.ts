import {
  EjecutorSql,
  ResultadoEjecucion,
  SentenciaSql,
  ValorSql,
} from '../../aplicacion/puertos/base-datos-local.puerto';
import { aplicarMigraciones, ErrorMigracion } from './aplicar-migraciones';
import { MIGRACIONES_LOCALES, MigracionLocal } from './migraciones-locales';

/** Ejecutor falso que simula solo lo que usan las migraciones: la tabla metadatos. */
class EjecutorFalso implements EjecutorSql {
  existeMetadatos = false;
  versionGuardada: string | null = null;
  readonly transacciones: SentenciaSql[][] = [];

  async ejecutar(): Promise<ResultadoEjecucion> {
    return { cambios: 0, ultimoId: null };
  }

  async consultar<T extends object>(sql: string): Promise<T[]> {
    if (sql.includes('sqlite_master')) {
      return (this.existeMetadatos ? [{ name: 'metadatos' }] : []) as T[];
    }
    return (this.versionGuardada === null ? [] : [{ valor: this.versionGuardada }]) as T[];
  }

  async ejecutarTransaccion(sentencias: readonly SentenciaSql[]): Promise<void> {
    this.transacciones.push([...sentencias]);
    if (sentencias.some((s) => s.sql.includes('CREATE TABLE IF NOT EXISTS metadatos'))) {
      this.existeMetadatos = true;
    }
    const registro = sentencias.find((s) => s.sql.startsWith('INSERT INTO metadatos'));
    const parametros: readonly ValorSql[] = registro?.parametros ?? [];
    if (registro) {
      this.versionGuardada = String(parametros[1]);
    }
  }
}

describe('aplicarMigraciones', () => {
  it('en una base nueva aplica todas las migraciones, crea metadatos y registra la versión', async () => {
    const ejecutor = new EjecutorFalso();

    const version = await aplicarMigraciones(ejecutor, MIGRACIONES_LOCALES);

    expect(version).toBe(MIGRACIONES_LOCALES.length);
    expect(ejecutor.transacciones).toHaveLength(MIGRACIONES_LOCALES.length);
    expect(ejecutor.existeMetadatos).toBe(true);
    expect(ejecutor.versionGuardada).toBe(String(MIGRACIONES_LOCALES.length));
  });

  it('F4: 003 crea las tablas del catálogo local y de las fotos guardadas (D-79, D-80)', () => {
    const migracion = MIGRACIONES_LOCALES.find((m) => m.version === 3);
    expect(migracion?.nombre).toBe('003-catalogo-local');
    const sql = migracion?.sentencias.join(' ') ?? '';
    for (const tabla of ['marcas_locales', 'productos_locales', 'fotos_locales']) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${tabla}`);
    }
    // El dinero se guarda como texto (RN-11) y nunca se borran datos del usuario.
    expect(sql).toMatch(/precio TEXT NOT NULL/);
    expect(sql).not.toMatch(/DROP|DELETE/i);
  });

  it('P-033: 002 crea la tabla catalogos_descargados con sus columnas (D-65)', () => {
    const migracion = MIGRACIONES_LOCALES[1];
    expect(migracion?.nombre).toBe('002-catalogos-descargados');
    const sql = migracion?.sentencias.join(' ') ?? '';
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS catalogos_descargados');
    for (const columna of [
      'id',
      'nombre',
      'marca_nombre',
      'marca_color',
      'marca_texto_sobre_color',
      'tamanio_bytes',
      'creado_en',
      'ruta_local',
      'descargado_en',
    ]) {
      expect(sql).toContain(`\n        ${columna} `);
    }
  });

  it('no vuelve a aplicar migraciones ya registradas (idempotente)', async () => {
    const ejecutor = new EjecutorFalso();
    await aplicarMigraciones(ejecutor, MIGRACIONES_LOCALES);

    await aplicarMigraciones(ejecutor, MIGRACIONES_LOCALES);

    expect(ejecutor.transacciones).toHaveLength(MIGRACIONES_LOCALES.length);
  });

  it('aplica solo las migraciones pendientes, en orden', async () => {
    const ejecutor = new EjecutorFalso();
    await aplicarMigraciones(ejecutor, MIGRACIONES_LOCALES);
    const conNueva: MigracionLocal[] = [
      ...MIGRACIONES_LOCALES,
      {
        version: MIGRACIONES_LOCALES.length + 1,
        nombre: 'nueva-prueba',
        sentencias: ['CREATE TABLE prueba (id TEXT)'],
      },
    ];

    const version = await aplicarMigraciones(ejecutor, conNueva);

    const total = MIGRACIONES_LOCALES.length + 1;
    expect(version).toBe(total);
    expect(ejecutor.transacciones).toHaveLength(total);
    expect(ejecutor.transacciones[total - 1][0].sql).toBe('CREATE TABLE prueba (id TEXT)');
    expect(ejecutor.versionGuardada).toBe(String(total));
  });

  it('rechaza migraciones con numeración no consecutiva', async () => {
    const saltada: MigracionLocal[] = [{ version: 2, nombre: '002-saltada', sentencias: [] }];

    await expect(aplicarMigraciones(new EjecutorFalso(), saltada)).rejects.toThrow(ErrorMigracion);
  });

  it('rechaza una base local más nueva que la app', async () => {
    const ejecutor = new EjecutorFalso();
    ejecutor.existeMetadatos = true;
    ejecutor.versionGuardada = String(MIGRACIONES_LOCALES.length + 1);

    await expect(aplicarMigraciones(ejecutor, MIGRACIONES_LOCALES)).rejects.toThrow(ErrorMigracion);
  });
});
