import { signal } from '@angular/core';
import { vi } from 'vitest';

import { SentenciaSql } from '../../compartido/aplicacion/puertos/base-datos-local.puerto';

import { Dinero } from '../../compartido/dominio/dinero';
import {
  CatalogoParaCarrito,
  ConsultaDisponibilidad,
  ProductoParaCarrito,
  RepositorioCarrito,
} from '../aplicacion/puertos/carrito.puertos';
import { EstadoRemoto, ItemCarrito, ItemGuardado } from '../dominio/carrito';
import { ItemEncargo } from '../dominio/encargo';

/** Dobles de prueba del módulo carrito. Datos ficticios. */

export function recordatorioFalso(texto: string | null = null) {
  return {
    texto: signal(texto),
    textoEnInicio: signal(texto),
    revisar: vi.fn(async () => undefined),
    silenciar: vi.fn(async () => undefined),
  };
}

export function accionesFalsas() {
  return {
    ocupado: signal(false),
    estaGuardado: vi.fn(() => false),
    agregar: vi.fn(async () => undefined),
    guardar: vi.fn(async () => undefined),
  };
}

export function productoParaCarrito(id: string, precio: string, nombre = `Producto ${id}`): ProductoParaCarrito {
  return {
    id,
    precio: Dinero.desdeTexto(precio),
    imagenUrl: `https://fotos.ejemplo.test/${id}.webp`,
    copia: { productoId: id, nombre, marcaId: 'marca-1', marcaNombre: 'Yanbal' },
  };
}

export class CatalogoParaCarritoFalso implements CatalogoParaCarrito {
  constructor(public productos: ProductoParaCarrito[] = []) {}

  async buscar(ids: readonly string[]): Promise<ReadonlyMap<string, ProductoParaCarrito>> {
    return new Map(this.productos.filter((p) => ids.includes(p.id)).map((p) => [p.id, p]));
  }
}

export class ConsultaDisponibilidadFalsa implements ConsultaDisponibilidad {
  llamadas: string[][] = [];
  fallo: Error | null = null;
  constructor(public estados: Record<string, EstadoRemoto> = {}) {}

  async consultar(ids: readonly string[]): Promise<ReadonlyMap<string, EstadoRemoto>> {
    this.llamadas.push([...ids]);
    if (this.fallo) throw this.fallo;
    return new Map(ids.filter((id) => this.estados[id]).map((id) => [id, this.estados[id]]));
  }
}

/** Repositorio en memoria con el mismo comportamiento que SQLite (por cuenta, D-89). */
export class RepositorioCarritoEnMemoria implements RepositorioCarrito {
  readonly carrito = new Map<string, ItemCarrito[]>();
  readonly guardados = new Map<string, ItemGuardado[]>();
  readonly encargos = new Map<string, ItemEncargo[]>();

  cambio: string | null = null;
  readonly silencios = new Map<string, string>();

  async ultimoCambio(): Promise<string | null> {
    return this.cambio;
  }

  async recordatorioSilenciadoEn(usuarioId: string): Promise<string | null> {
    return this.silencios.get(usuarioId) ?? null;
  }

  async silenciarRecordatorio(usuarioId: string, ahora: string): Promise<void> {
    this.silencios.set(usuarioId, ahora);
  }

  sentenciaQuitarDelCarrito(usuarioId: string, productoId: string): SentenciaSql {
    return { sql: 'DELETE FROM carrito_items', parametros: [usuarioId, productoId] };
  }

  sentenciaQuitarEncargo(usuarioId: string, clave: string): SentenciaSql {
    return { sql: 'DELETE FROM carrito_encargos', parametros: [usuarioId, clave] };
  }

  /** Aplica las sentencias de arriba, como haría la transacción que guarda el pedido (APP-05). */
  async aplicar(sentencias: readonly SentenciaSql[]): Promise<void> {
    for (const { sql, parametros = [] } of sentencias) {
      const [usuarioId, clave] = parametros.map(String) as [string, string];
      if (sql.includes('carrito_items')) await this.quitarDelCarrito(usuarioId, clave);
      else await this.quitarEncargo(usuarioId, clave);
    }
  }

  async listarEncargos(usuarioId: string): Promise<ItemEncargo[]> {
    return [...(this.encargos.get(usuarioId) ?? [])];
  }

  async guardarEncargo(usuarioId: string, item: ItemEncargo): Promise<void> {
    const lista = this.encargos.get(usuarioId) ?? [];
    const indice = lista.findIndex((i) => i.clave === item.clave);
    if (indice >= 0) lista[indice] = { ...(lista[indice] as ItemEncargo), cantidad: item.cantidad };
    else lista.push(item);
    this.encargos.set(usuarioId, lista);
  }

  async quitarEncargo(usuarioId: string, clave: string): Promise<void> {
    this.encargos.set(usuarioId, (this.encargos.get(usuarioId) ?? []).filter((i) => i.clave !== clave));
  }

  async listarCarrito(usuarioId: string): Promise<ItemCarrito[]> {
    return [...(this.carrito.get(usuarioId) ?? [])];
  }

  async listarGuardados(usuarioId: string): Promise<ItemGuardado[]> {
    return [...(this.guardados.get(usuarioId) ?? [])];
  }

  async guardarEnCarrito(usuarioId: string, item: ItemCarrito): Promise<void> {
    const lista = this.carrito.get(usuarioId) ?? [];
    const indice = lista.findIndex((i) => i.productoId === item.productoId);
    if (indice >= 0) lista[indice] = { ...lista[indice], cantidad: item.cantidad };
    else lista.push(item);
    this.carrito.set(usuarioId, lista);
  }

  async quitarDelCarrito(usuarioId: string, productoId: string): Promise<void> {
    this.carrito.set(usuarioId, (this.carrito.get(usuarioId) ?? []).filter((i) => i.productoId !== productoId));
  }

  async guardarParaDespues(usuarioId: string, item: ItemGuardado): Promise<void> {
    const lista = this.guardados.get(usuarioId) ?? [];
    if (!lista.some((i) => i.productoId === item.productoId)) lista.push(item);
    this.guardados.set(usuarioId, lista);
  }

  async quitarGuardado(usuarioId: string, productoId: string): Promise<void> {
    this.guardados.set(usuarioId, (this.guardados.get(usuarioId) ?? []).filter((i) => i.productoId !== productoId));
  }

  async moverAGuardados(usuarioId: string, item: ItemGuardado): Promise<void> {
    await this.guardarParaDespues(usuarioId, item);
    await this.quitarDelCarrito(usuarioId, item.productoId);
  }

  async moverAlCarrito(usuarioId: string, item: ItemCarrito): Promise<void> {
    await this.guardarEnCarrito(usuarioId, item);
    await this.quitarGuardado(usuarioId, item.productoId);
  }

  async borrarDeCuenta(usuarioId: string): Promise<void> {
    this.carrito.delete(usuarioId);
    this.guardados.delete(usuarioId);
    this.encargos.delete(usuarioId);
  }
}
