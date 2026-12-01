/**
 * Migraciones locales de SQLite, numeradas y aplicadas en orden al arrancar.
 *
 * Reglas:
 * - Nunca modifiques una migración ya publicada: agrega una nueva (002-…, 003-…).
 * - Nunca borres datos del usuario (carrito, guardados, cola de cambios) en una migración.
 * - El dinero se guarda como texto decimal y se calcula con `Dinero`.
 */
export interface MigracionLocal {
  readonly version: number;
  readonly nombre: string;
  readonly sentencias: readonly string[];
}

export const MIGRACIONES_LOCALES: readonly MigracionLocal[] = [
  {
    version: 1,
    nombre: '001-inicial',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS metadatos (
        clave TEXT PRIMARY KEY NOT NULL,
        valor TEXT NOT NULL
      )`,
    ],
  },
  {
    // P-033 / D-65: ficha de los catálogos PDF descargados, para listarlos y abrirlos sin
    // conexión. El PDF vive en el almacenamiento privado de la app (`ruta_local`), no aquí.
    version: 2,
    nombre: '002-catalogos-descargados',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS catalogos_descargados (
        id TEXT PRIMARY KEY NOT NULL,
        nombre TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        marca_color TEXT NOT NULL,
        marca_texto_sobre_color TEXT NOT NULL,
        tamanio_bytes INTEGER NOT NULL CHECK (tamanio_bytes > 0),
        creado_en TEXT NOT NULL,
        ruta_local TEXT NOT NULL,
        descargado_en TEXT NOT NULL
      )`,
    ],
  },
];
