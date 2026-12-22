import { CodigoEncargo } from '../../dominio/codigo-encargo';

/** Marca con un índice descargado (para elegirla en «Agregar por código»). */
export interface MarcaConIndice {
  readonly id: string;
  readonly nombre: string;
}

/** Un código de un catálogo concreto. */
export interface ClaveCodigo {
  readonly catalogoId: string;
  readonly codigo: string;
}

/**
 * Índice de códigos por encargo guardado en el celular (tabla local `codigos_encargo`). Se
 * reemplaza entero en cada descarga; se lee sin conexión (RNF-06).
 */
export interface IndiceEncargoLocal {
  /** Reemplaza todo el índice en una sola transacción. */
  reemplazar(codigos: readonly CodigoEncargo[], actualizadoEn: string): Promise<void>;
  /** Cuándo se descargó por última vez; `null` si nunca. */
  actualizadoEn(): Promise<string | null>;
  marcas(): Promise<MarcaConIndice[]>;
  /** El código exacto (ya normalizado) en los catálogos de la marca. */
  buscar(marcaId: string, codigo: string): Promise<CodigoEncargo[]>;
  /** Los códigos de un SET de combinación (D-111). */
  delGrupo(catalogoId: string, grupo: string): Promise<CodigoEncargo[]>;
  /** D-119: todos los códigos de un catálogo (para los botones «Pedir» de la revista). */
  delCatalogo(catalogoId: string): Promise<CodigoEncargo[]>;
  /** F10: todos los códigos guardados, para que el chatbot busque en ellos. */
  todos(): Promise<CodigoEncargo[]>;
  /** Los códigos indicados que siguen en el índice (para el carrito). */
  buscarClaves(claves: readonly ClaveCodigo[]): Promise<CodigoEncargo[]>;
}
