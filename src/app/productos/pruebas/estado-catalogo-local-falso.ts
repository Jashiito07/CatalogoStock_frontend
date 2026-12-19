import { signal } from '@angular/core';
import { vi } from 'vitest';

import { EstadoCatalogoLocal } from '../presentacion/estado-catalogo-local';

/** Doble del estado del catálogo descargado para las pruebas de pantallas (F4). */
export function crearEstadoCatalogoLocalFalso() {
  const estado = {
    enLinea: signal(true),
    actualizando: signal(false),
    actualizadoEn: signal<string | null>('2026-12-03T15:00:00Z'),
    textoActualizado: signal<string | null>('Actualizado hace 5 min'),
    error: signal(false),
    version: signal(0),
    guardaFotos: false,
    fotosGrandesPendientes: signal(0),
    descargandoFotos: signal(false),
    avanceFotos: signal<{ hechas: number; total: number } | null>(null),
    iniciar: vi.fn(),
    actualizar: vi.fn(async () => true),
    guardarFotoGrande: vi.fn(),
    descargarFotosGrandes: vi.fn(async () => 0),
    contarFotosPendientes: vi.fn(async () => undefined),
  };
  return {
    estado,
    proveedor: { provide: EstadoCatalogoLocal, useValue: estado as unknown as EstadoCatalogoLocal },
  };
}
