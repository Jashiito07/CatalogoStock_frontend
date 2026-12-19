import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { GestorSesion } from '../../usuarios/aplicacion/gestor-sesion';
import { ConectividadFalsa } from '../../usuarios/pruebas/dobles';
import { SincronizarCatalogo } from '../aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { CATALOGO_LOCAL, FOTOS_LOCALES } from '../productos.providers';
import { CatalogoLocalEnMemoria, crearApiProductosFalsa, FotosLocalesEnMemoria } from '../pruebas/datos-de-prueba';
import { EstadoCatalogoLocal } from './estado-catalogo-local';

async function esperar(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}

function preparar(conSesion: boolean, conectado = true) {
  const conectividad = new ConectividadFalsa(conectado);
  const catalogo = new CatalogoLocalEnMemoria();
  const fotos = new FotosLocalesEnMemoria(false);
  const api = crearApiProductosFalsa();
  const sincronizar = new SincronizarCatalogo(api, catalogo, fotos, conectividad);
  const oyentes: ((s: unknown) => void)[] = [];
  const gestor = {
    actual: vi.fn(() => (conSesion ? { tokenAcceso: 't' } : null)),
    suscribir: vi.fn((oyente: (s: unknown) => void) => {
      oyentes.push(oyente);
      return () => undefined;
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: CONECTIVIDAD, useValue: conectividad },
      { provide: CATALOGO_LOCAL, useValue: catalogo },
      { provide: FOTOS_LOCALES, useValue: fotos },
      { provide: SincronizarCatalogo, useValue: sincronizar },
      { provide: GestorSesion, useValue: gestor },
    ],
  });
  return { estado: TestBed.inject(EstadoCatalogoLocal), api, conectividad, oyentes, catalogo };
}

describe('EstadoCatalogoLocal (D-81)', () => {
  it('al abrir la app con sesión y conexión descarga el catálogo y sube la versión', async () => {
    const { estado, api } = preparar(true);
    estado.iniciar();
    await esperar();
    expect(api.listarMarcas).toHaveBeenCalledTimes(1);
    expect(estado.version()).toBe(1);
    expect(estado.textoActualizado()).toBe('Actualizado hace un momento');
    expect(estado.actualizando()).toBe(false);
  });

  it('sin sesión no descarga; al iniciar sesión, sí', async () => {
    const { estado, api, oyentes } = preparar(false);
    estado.iniciar();
    await esperar();
    expect(api.listarMarcas).not.toHaveBeenCalled();
    oyentes.forEach((o) => o({ tokenAcceso: 't' }));
    await esperar();
    expect(api.listarMarcas).toHaveBeenCalledTimes(1);
  });

  it('al volver la conexión descarga de nuevo', async () => {
    const { estado, api, conectividad } = preparar(true, false);
    estado.iniciar();
    await esperar();
    expect(api.listarMarcas).not.toHaveBeenCalled();
    conectividad.cambiar(true);
    await esperar();
    expect(estado.enLinea()).toBe(true);
    expect(api.listarMarcas).toHaveBeenCalledTimes(1);
  });

  it('si la descarga falla, avisa con error y conserva la versión', async () => {
    const { estado, api } = preparar(true);
    api.listarMarcas.mockRejectedValue(new Error('caído'));
    expect(await estado.actualizar()).toBe(false);
    expect(estado.error()).toBe(true);
    expect(estado.version()).toBe(0);
  });
});
