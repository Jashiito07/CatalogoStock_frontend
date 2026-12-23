import { CLAVES_METADATOS } from '../../compartido/aplicacion/claves-metadatos';
import { BaseDatosLocal, SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { Dinero } from '../../compartido/dominio/dinero';
import { RepositorioCarrito } from '../aplicacion/puertos/carrito.puertos';
import { ItemCarrito, ItemGuardado, limitarCantidad } from '../dominio/carrito';
import { ItemEncargo } from '../dominio/encargo';

interface FilaEncargo {
  readonly clave: string;
  readonly catalogo_id: string;
  readonly marca_id: string;
  readonly marca_nombre: string;
  readonly codigos: string;
  readonly nombre: string;
  readonly precio_al_agregar: string;
  readonly precio_normal: string | null;
  readonly dos_por_uno: number;
  readonly cantidad: number;
  readonly agregado_en: string;
}

function aItemEncargo(fila: FilaEncargo): ItemEncargo {
  return {
    clave: fila.clave,
    catalogoId: fila.catalogo_id,
    marcaId: fila.marca_id,
    marcaNombre: fila.marca_nombre,
    codigos: fila.codigos.split('+').filter((c) => c !== ''),
    nombre: fila.nombre,
    precio: Dinero.desdeTexto(fila.precio_al_agregar),
    precioNormal: fila.precio_normal === null ? null : Dinero.desdeTexto(fila.precio_normal),
    dosPorUno: Number(fila.dos_por_uno) === 1,
    cantidad: limitarCantidad(Number(fila.cantidad)),
    agregadoEn: fila.agregado_en,
  };
}

interface FilaCarrito {
  readonly producto_id: string;
  readonly cantidad: number;
  readonly precio_al_agregar: string;
  readonly nombre: string;
  readonly marca_id: string;
  readonly marca_nombre: string;
  readonly agregado_en: string;
}

interface FilaGuardado {
  readonly producto_id: string;
  readonly precio_al_guardar: string;
  readonly nombre: string;
  readonly marca_id: string;
  readonly marca_nombre: string;
  readonly guardado_en: string;
}

function aItemCarrito(fila: FilaCarrito): ItemCarrito {
  return {
    productoId: fila.producto_id,
    cantidad: limitarCantidad(Number(fila.cantidad)),
    precio: Dinero.desdeTexto(fila.precio_al_agregar),
    nombre: fila.nombre,
    marcaId: fila.marca_id,
    marcaNombre: fila.marca_nombre,
    agregadoEn: fila.agregado_en,
  };
}

function aItemGuardado(fila: FilaGuardado): ItemGuardado {
  return {
    productoId: fila.producto_id,
    precio: Dinero.desdeTexto(fila.precio_al_guardar),
    nombre: fila.nombre,
    marcaId: fila.marca_id,
    marcaNombre: fila.marca_nombre,
    guardadoEn: fila.guardado_en,
  };
}

function sentenciaCarrito(usuarioId: string, item: ItemCarrito, ahora: string): SentenciaSql {
  // Conserva la fecha y el precio con que se agregó si ya estaba (D-86 compara con ese precio).
  return {
    sql:
      'INSERT INTO carrito_items (usuario_id, producto_id, cantidad, precio_al_agregar, nombre, ' +
      'marca_id, marca_nombre, agregado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
      'ON CONFLICT (usuario_id, producto_id) DO UPDATE SET cantidad = excluded.cantidad, ' +
      'actualizado_en = excluded.actualizado_en',
    parametros: [
      usuarioId,
      item.productoId,
      limitarCantidad(item.cantidad),
      item.precio.aTexto(),
      item.nombre,
      item.marcaId,
      item.marcaNombre,
      item.agregadoEn,
      ahora,
    ],
  };
}

function sentenciaGuardado(usuarioId: string, item: ItemGuardado): SentenciaSql {
  return {
    sql:
      'INSERT OR IGNORE INTO guardados (usuario_id, producto_id, precio_al_guardar, nombre, ' +
      'marca_id, marca_nombre, guardado_en) VALUES (?, ?, ?, ?, ?, ?, ?)',
    parametros: [
      usuarioId,
      item.productoId,
      item.precio.aTexto(),
      item.nombre,
      item.marcaId,
      item.marcaNombre,
      item.guardadoEn,
    ],
  };
}

const claveRecordatorio = (usuarioId: string) => `${CLAVES_METADATOS.recordatorioCarrito}${usuarioId}`;

/** Carrito y guardados en SQLite (migración 004; D-89: cada cuenta los suyos). */
export class RepositorioCarritoSqlite implements RepositorioCarrito {
  constructor(private readonly baseDatos: BaseDatosLocal) {}

  async listarCarrito(usuarioId: string): Promise<ItemCarrito[]> {
    const filas = await this.baseDatos.consultar<FilaCarrito>(
      'SELECT producto_id, cantidad, precio_al_agregar, nombre, marca_id, marca_nombre, agregado_en ' +
        'FROM carrito_items WHERE usuario_id = ? ORDER BY agregado_en, producto_id',
      [usuarioId],
    );
    return filas.map(aItemCarrito);
  }

  async listarGuardados(usuarioId: string): Promise<ItemGuardado[]> {
    const filas = await this.baseDatos.consultar<FilaGuardado>(
      'SELECT producto_id, precio_al_guardar, nombre, marca_id, marca_nombre, guardado_en ' +
        'FROM guardados WHERE usuario_id = ? ORDER BY guardado_en DESC, producto_id',
      [usuarioId],
    );
    return filas.map(aItemGuardado);
  }

  async guardarEnCarrito(usuarioId: string, item: ItemCarrito, ahora: string): Promise<void> {
    const { sql, parametros } = sentenciaCarrito(usuarioId, item, ahora);
    await this.baseDatos.ejecutar(sql, parametros);
  }

  async quitarDelCarrito(usuarioId: string, productoId: string): Promise<void> {
    const { sql, parametros } = this.sentenciaQuitarDelCarrito(usuarioId, productoId);
    await this.baseDatos.ejecutar(sql, parametros);
  }

  sentenciaQuitarDelCarrito(usuarioId: string, productoId: string): SentenciaSql {
    return {
      sql: 'DELETE FROM carrito_items WHERE usuario_id = ? AND producto_id = ?',
      parametros: [usuarioId, productoId],
    };
  }

  async guardarParaDespues(usuarioId: string, item: ItemGuardado): Promise<void> {
    const { sql, parametros } = sentenciaGuardado(usuarioId, item);
    await this.baseDatos.ejecutar(sql, parametros);
  }

  async quitarGuardado(usuarioId: string, productoId: string): Promise<void> {
    await this.baseDatos.ejecutar(
      'DELETE FROM guardados WHERE usuario_id = ? AND producto_id = ?',
      [usuarioId, productoId],
    );
  }

  moverAGuardados(usuarioId: string, item: ItemGuardado): Promise<void> {
    return this.baseDatos.ejecutarTransaccion([
      sentenciaGuardado(usuarioId, item),
      {
        sql: 'DELETE FROM carrito_items WHERE usuario_id = ? AND producto_id = ?',
        parametros: [usuarioId, item.productoId],
      },
    ]);
  }

  moverAlCarrito(usuarioId: string, item: ItemCarrito, ahora: string): Promise<void> {
    return this.baseDatos.ejecutarTransaccion([
      sentenciaCarrito(usuarioId, item, ahora),
      {
        sql: 'DELETE FROM guardados WHERE usuario_id = ? AND producto_id = ?',
        parametros: [usuarioId, item.productoId],
      },
    ]);
  }

  async listarEncargos(usuarioId: string): Promise<ItemEncargo[]> {
    const filas = await this.baseDatos.consultar<FilaEncargo>(
      'SELECT clave, catalogo_id, marca_id, marca_nombre, codigos, nombre, precio_al_agregar, ' +
        'precio_normal, dos_por_uno, cantidad, agregado_en FROM carrito_encargos ' +
        'WHERE usuario_id = ? ORDER BY agregado_en, clave',
      [usuarioId],
    );
    return filas.map(aItemEncargo);
  }

  async guardarEncargo(usuarioId: string, item: ItemEncargo, ahora: string): Promise<void> {
    // Conserva el precio y la fecha con que se agregó si ya estaba (D-86 compara con ese precio).
    await this.baseDatos.ejecutar(
      'INSERT INTO carrito_encargos (usuario_id, clave, catalogo_id, marca_id, marca_nombre, codigos, ' +
        'nombre, precio_al_agregar, precio_normal, dos_por_uno, cantidad, agregado_en, actualizado_en) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ' +
        'ON CONFLICT (usuario_id, clave) DO UPDATE SET cantidad = excluded.cantidad, ' +
        'actualizado_en = excluded.actualizado_en',
      [
        usuarioId,
        item.clave,
        item.catalogoId,
        item.marcaId,
        item.marcaNombre,
        item.codigos.join('+'),
        item.nombre,
        item.precio.aTexto(),
        item.precioNormal?.aTexto() ?? null,
        item.dosPorUno ? 1 : 0,
        limitarCantidad(item.cantidad),
        item.agregadoEn,
        ahora,
      ],
    );
  }

  async quitarEncargo(usuarioId: string, clave: string): Promise<void> {
    const { sql, parametros } = this.sentenciaQuitarEncargo(usuarioId, clave);
    await this.baseDatos.ejecutar(sql, parametros);
  }

  sentenciaQuitarEncargo(usuarioId: string, clave: string): SentenciaSql {
    return {
      sql: 'DELETE FROM carrito_encargos WHERE usuario_id = ? AND clave = ?',
      parametros: [usuarioId, clave],
    };
  }

  async ultimoCambio(usuarioId: string): Promise<string | null> {
    const filas = await this.baseDatos.consultar<{ ultimo: string | null }>(
      'SELECT MAX(actualizado_en) AS ultimo FROM (' +
        'SELECT actualizado_en FROM carrito_items WHERE usuario_id = ? UNION ALL ' +
        'SELECT actualizado_en FROM carrito_encargos WHERE usuario_id = ?)',
      [usuarioId, usuarioId],
    );
    return filas[0]?.ultimo ?? null;
  }

  async recordatorioSilenciadoEn(usuarioId: string): Promise<string | null> {
    const filas = await this.baseDatos.consultar<{ valor: string }>('SELECT valor FROM metadatos WHERE clave = ?', [
      claveRecordatorio(usuarioId),
    ]);
    return filas[0]?.valor ?? null;
  }

  async silenciarRecordatorio(usuarioId: string, ahora: string): Promise<void> {
    await this.baseDatos.ejecutar('INSERT OR REPLACE INTO metadatos (clave, valor) VALUES (?, ?)', [
      claveRecordatorio(usuarioId),
      ahora,
    ]);
  }

  borrarDeCuenta(usuarioId: string): Promise<void> {
    return this.baseDatos.ejecutarTransaccion([
      { sql: 'DELETE FROM carrito_items WHERE usuario_id = ?', parametros: [usuarioId] },
      { sql: 'DELETE FROM guardados WHERE usuario_id = ?', parametros: [usuarioId] },
      { sql: 'DELETE FROM carrito_encargos WHERE usuario_id = ?', parametros: [usuarioId] },
      { sql: 'DELETE FROM metadatos WHERE clave = ?', parametros: [claveRecordatorio(usuarioId)] },
    ]);
  }
}
