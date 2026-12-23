import { Mocked, vi } from 'vitest';

import {
  Conectividad,
  TipoConexion,
} from '../../compartido/aplicacion/puertos/conectividad.puerto';
import { AlmacenSesion } from '../aplicacion/puertos/almacen-sesion.puerto';
import { ApiUsuarios } from '../aplicacion/puertos/api-usuarios.puerto';
import { AvisoPrivacidad } from '../dominio/aviso-privacidad';
import { Sesion } from '../dominio/sesion';
import { SESION_DE_PRUEBA } from './datos-de-prueba';

/** Dobles de prueba de los puertos del módulo usuarios. */

export const AVISO_DE_PRUEBA: AvisoPrivacidad = {
  version: '2026-11-1',
  titulo: 'Aviso de privacidad de CatálogoStock',
  contenido: 'PROVISIONAL - revisar antes de publicar\n\n# Aviso\n\nTexto.',
  vigenteDesde: '2026-11-05T00:00:00-05:00',
};

export function crearApiFalsa(): Mocked<ApiUsuarios> {
  return {
    registrar: vi.fn<ApiUsuarios['registrar']>(async () => SESION_DE_PRUEBA.usuario),
    ingresarCliente: vi.fn<ApiUsuarios['ingresarCliente']>(async () => SESION_DE_PRUEBA),
    ingresarConGoogle: vi.fn<ApiUsuarios['ingresarConGoogle']>(async () => SESION_DE_PRUEBA),
    renovar: vi.fn<ApiUsuarios['renovar']>(async () => SESION_DE_PRUEBA),
    salir: vi.fn<ApiUsuarios['salir']>(async () => undefined),
    obtenerUsuarioActual: vi.fn<ApiUsuarios['obtenerUsuarioActual']>(
      async () => SESION_DE_PRUEBA.usuario,
    ),
    eliminarMiCuenta: vi.fn<ApiUsuarios['eliminarMiCuenta']>(async () => undefined),
    solicitarCodigoEliminacion: vi.fn<ApiUsuarios['solicitarCodigoEliminacion']>(
      async () => undefined,
    ),
    eliminarCuentaConCodigo: vi.fn<ApiUsuarios['eliminarCuentaConCodigo']>(async () => undefined),
    actualizarMisDatos: vi.fn<ApiUsuarios['actualizarMisDatos']>(
      async () => SESION_DE_PRUEBA.usuario,
    ),
    obtenerAvisoPrivacidad: vi.fn<ApiUsuarios['obtenerAvisoPrivacidad']>(
      async () => AVISO_DE_PRUEBA,
    ),
    recuperarClave: vi.fn<ApiUsuarios['recuperarClave']>(async () => undefined),
    cambiarClave: vi.fn<ApiUsuarios['cambiarClave']>(async () => undefined),
    solicitarVerificacionCorreo: vi.fn<ApiUsuarios['solicitarVerificacionCorreo']>(
      async () => undefined,
    ),
    confirmarVerificacionCorreo: vi.fn<ApiUsuarios['confirmarVerificacionCorreo']>(
      async () => undefined,
    ),
    solicitarRecuperacionPorCorreo: vi.fn<ApiUsuarios['solicitarRecuperacionPorCorreo']>(
      async () => undefined,
    ),
  };
}

export class AlmacenSesionEnMemoria implements AlmacenSesion {
  readonly eligeDuracion = true;
  /** Lo último que se pidió con «Mantener mi sesión» (D-203); `null` si no se pidió nada. */
  mantenida: boolean | null = null;

  constructor(public guardada: Sesion | null = null) {}

  mantener(valor: boolean): void {
    this.mantenida = valor;
  }

  enExclusiva<T>(tarea: () => Promise<T>): Promise<T> {
    return tarea();
  }

  async leer(): Promise<Sesion | null> {
    return this.guardada;
  }

  async guardar(sesion: Sesion): Promise<void> {
    this.guardada = sesion;
  }

  async borrar(): Promise<void> {
    this.guardada = null;
  }
}

export class ConectividadFalsa implements Conectividad {
  private oyentes: ((conectado: boolean) => void)[] = [];

  /** Tipo de red que informa cuando hay conexión (por defecto, Wi-Fi). */
  tipo: TipoConexion = 'wifi';

  constructor(public conectado = true) {}

  async estaConectado(): Promise<boolean> {
    return this.conectado;
  }

  async tipoConexion(): Promise<TipoConexion> {
    return this.conectado ? this.tipo : 'ninguna';
  }

  async alCambiar(oyente: (conectado: boolean) => void): Promise<() => void> {
    this.oyentes.push(oyente);
    return () => {
      this.oyentes = this.oyentes.filter((o) => o !== oyente);
    };
  }

  cambiar(conectado: boolean): void {
    this.conectado = conectado;
    for (const oyente of this.oyentes) oyente(conectado);
  }
}
