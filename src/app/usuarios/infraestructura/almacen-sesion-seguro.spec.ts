import { SESION_DE_PRUEBA } from '../pruebas/datos-de-prueba';
import {
  AlmacenSesionSeguro,
  AlmacenTexto,
  AlmacenTextoNavegador,
  Candados,
  CLAVE_SESION,
  crearAlmacenTexto,
} from './almacen-sesion-seguro';

/** Doble de `Storage` (Node no expone los almacenes del navegador en las pruebas). */
class StorageEnMemoria {
  private readonly datos = new Map<string, string>();
  get length() {
    return this.datos.size;
  }
  clear() {
    this.datos.clear();
  }
  getItem(clave: string) {
    return this.datos.get(clave) ?? null;
  }
  key(indice: number) {
    return [...this.datos.keys()][indice] ?? null;
  }
  removeItem(clave: string) {
    this.datos.delete(clave);
  }
  setItem(clave: string, valor: string) {
    this.datos.set(clave, valor);
  }
}

class AlmacenTextoEnMemoria implements AlmacenTexto {
  readonly datos = new Map<string, string>();
  async leer(clave: string) {
    return this.datos.get(clave) ?? null;
  }
  async escribir(clave: string, valor: string) {
    this.datos.set(clave, valor);
  }
  async borrar(clave: string) {
    this.datos.delete(clave);
  }
}

describe('AlmacenSesionSeguro (D-16)', () => {
  it('guarda, lee y borra la sesión', async () => {
    const almacen = new AlmacenSesionSeguro(new AlmacenTextoEnMemoria());

    expect(await almacen.leer()).toBeNull();
    await almacen.guardar(SESION_DE_PRUEBA);
    expect(await almacen.leer()).toEqual(SESION_DE_PRUEBA);
    await almacen.borrar();
    expect(await almacen.leer()).toBeNull();
  });

  it.each([['JSON dañado', '{no-es-json'], ['forma inesperada', '{"tokenAcceso":"x"}']])(
    'descarta una sesión guardada con %s',
    async (_caso, texto) => {
      const texto_ = new AlmacenTextoEnMemoria();
      texto_.datos.set(CLAVE_SESION, texto);
      const almacen = new AlmacenSesionSeguro(texto_);

      expect(await almacen.leer()).toBeNull();
      expect(texto_.datos.has(CLAVE_SESION)).toBe(false);
    },
  );

  it('D-16: en Android usa el almacenamiento seguro del plugin y la duración no se elige', () => {
    const fabricaNavegador = vi.fn(navegador);
    const texto = crearAlmacenTexto(true, fabricaNavegador);
    expect(texto).not.toBeInstanceOf(AlmacenTextoNavegador);
    expect(fabricaNavegador).not.toHaveBeenCalled();
    expect(new AlmacenSesionSeguro(texto).eligeDuracion).toBe(false);
  });
});

function navegador() {
  return { pestania: new StorageEnMemoria(), equipo: new StorageEnMemoria() };
}

describe('Sesión en el navegador: «Mantener mi sesión» (D-203, APP-03)', () => {
  const abrir = (almacenes: ReturnType<typeof navegador>) =>
    new AlmacenSesionSeguro(crearAlmacenTexto(false, () => almacenes));

  it('por defecto la guarda solo en la pestaña', async () => {
    const almacenes = navegador();
    const almacen = abrir(almacenes);

    expect(almacen.eligeDuracion).toBe(true);
    await almacen.guardar(SESION_DE_PRUEBA);

    expect(almacenes.pestania.length).toBe(1);
    expect(almacenes.equipo.length).toBe(0);
  });

  it('con la casilla marcada sigue abierta al volver a entrar, también tras renovar', async () => {
    const almacenes = navegador();
    const almacen = abrir(almacenes);
    almacen.mantener(true);
    await almacen.guardar(SESION_DE_PRUEBA);

    // Otra visita: la pestaña empieza vacía.
    const visita = { ...almacenes, pestania: new StorageEnMemoria() };
    const almacenNuevo = abrir(visita);
    expect(await almacenNuevo.leer()).toEqual(SESION_DE_PRUEBA);
    await almacenNuevo.guardar(SESION_DE_PRUEBA);
    expect(visita.pestania.length).toBe(0);
    expect(visita.equipo.length).toBe(1);
  });

  it('al salir la borra de los dos lugares y la próxima vuelve a ser solo de la pestaña', async () => {
    const almacenes = navegador();
    const almacen = abrir(almacenes);
    almacen.mantener(true);
    await almacen.guardar(SESION_DE_PRUEBA);

    await almacen.borrar();
    expect(almacenes.pestania.length + almacenes.equipo.length).toBe(0);
    await almacen.guardar(SESION_DE_PRUEBA);
    expect(almacenes.equipo.length).toBe(0);
  });

  it('D-207: la casilla marcada se recuerda al ir a Google y volver, y desmarcarla la olvida', async () => {
    const almacenes = navegador();
    abrir(almacenes).mantener(true);
    const alVolver = abrir(almacenes);
    expect(alVolver.mantenida).toBe(true);
    await alVolver.guardar(SESION_DE_PRUEBA);
    expect(almacenes.equipo.length).toBe(1);

    alVolver.mantener(false);
    expect(abrir(navegador()).mantenida).toBe(false);
    expect(almacenes.pestania.length).toBe(0);
  });

  it('las tareas en exclusiva usan el candado del navegador si existe', async () => {
    const request = vi.fn((_nombre: string, tarea: () => Promise<unknown>) => tarea());
    const almacen = new AlmacenSesionSeguro(
      crearAlmacenTexto(false, () => ({ ...navegador(), candados: { request } as unknown as Candados })),
    );

    expect(await almacen.enExclusiva(async () => 'hecho')).toBe('hecho');
    expect(request).toHaveBeenCalledOnce();
  });
});
