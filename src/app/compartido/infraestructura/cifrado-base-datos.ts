import { SQLiteConnection } from '@capacitor-community/sqlite';

/** Lo que se usa del complemento para cifrar la base. */
export type SqliteCifrable = Pick<
  SQLiteConnection,
  | 'isSecretStored'
  | 'setEncryptionSecret'
  | 'isDatabase'
  | 'isDatabaseEncrypted'
  | 'createConnection'
  | 'closeConnection'
>;

/** Clave aleatoria de 256 bits. Se crea en el celular y nunca sale de él. */
function claveNueva(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * D-204: deja la base de Android cifrada (SQLCipher) antes de abrirla. Devuelve si se abre cifrada.
 *
 * - La clave se crea una sola vez y el complemento la guarda protegida con el Keystore.
 * - Una base de una versión anterior se cifra con sus datos: el carrito y los pedidos por enviar
 *   se conservan.
 * - Si no se puede cifrar (por ejemplo, sin espacio), la base original sigue intacta: se abre
 *   como antes y se intenta de nuevo la próxima vez.
 */
export async function asegurarBaseCifrada(sqlite: SqliteCifrable, nombre: string): Promise<boolean> {
  if (!(await sqlite.isSecretStored()).result) {
    await sqlite.setEncryptionSecret(claveNueva());
  }
  if (await yaEstaCifrada(sqlite, nombre)) return true;
  try {
    const conexion = await sqlite.createConnection(nombre, true, 'encryption', 1, false);
    try {
      await conexion.open();
    } finally {
      // Se vuelve a abrir en modo normal: el modo `encryption` cifraría otra vez.
      await sqlite.closeConnection(nombre, false);
    }
  } catch (error) {
    console.warn('No se pudo cifrar la base local; se intentará de nuevo.', error);
  }
  return yaEstaCifrada(sqlite, nombre);
}

/** Una base que aún no existe cuenta como cifrada: se crea así. */
async function yaEstaCifrada(sqlite: SqliteCifrable, nombre: string): Promise<boolean> {
  if (!(await sqlite.isDatabase(nombre)).result) return true;
  return (await sqlite.isDatabaseEncrypted(nombre)).result === true;
}
