import { SentenciaSql } from '../../../compartido/aplicacion/puertos/base-datos-local.puerto';
import { LineaParaPedir, PedidoApp, PedidoServidor, SolicitudPedido } from '../../dominio/pedido';

/** Un pedido en la cola de envío (RF-SIN-02): su clave y la solicitud con el UUID del cambio. */
export interface PedidoEnCola {
  readonly clave: string;
  readonly solicitud: SolicitudPedido;
  /** APP-01: al recibirlo el servidor, se cancela enseguida. */
  readonly cancelar: boolean;
}

/**
 * Pedidos de cada cuenta en SQLite (tabla `pedidos_locales`, migración 007). Es también la cola de
 * envío: los `PENDIENTE` se reenvían solos y sobreviven al cierre de la app (RNF-08).
 */
export interface RepositorioPedidosLocales {
  /** Del más nuevo al más viejo. */
  listar(usuarioId: string): Promise<PedidoApp[]>;
  buscar(usuarioId: string, clave: string): Promise<PedidoApp | null>;
  /** APP-05: guarda el pedido y ejecuta `ademas` (vaciar el carrito) en una sola transacción. */
  guardarNuevo(
    usuarioId: string,
    pedido: PedidoApp,
    solicitud: SolicitudPedido,
    ademas: readonly SentenciaSql[],
  ): Promise<void>;
  /** Lo que se pidió, mientras el servidor no lo haya recibido. */
  solicitud(usuarioId: string, clave: string): Promise<SolicitudPedido | null>;
  /** APP-01: sigue en la cola, pero para cancelarlo. */
  marcarPorCancelar(usuarioId: string, clave: string): Promise<void>;
  /** En el orden en que se crearon. */
  pendientes(usuarioId: string): Promise<PedidoEnCola[]>;
  /** El servidor lo recibió: queda su copia oficial y sale de la cola. */
  marcarEnviado(usuarioId: string, clave: string, pedido: PedidoApp): Promise<void>;
  /** El servidor no lo aceptó (datos inválidos): sale de la cola con el motivo. */
  marcarRechazado(usuarioId: string, clave: string, motivo: string): Promise<void>;
  /** Falló el envío por la red o el servidor: sigue en la cola con el último error. */
  registrarError(usuarioId: string, clave: string, motivo: string): Promise<void>;
  /** CA-18: guarda la copia del servidor (si el pedido ya estaba, por su id, lo actualiza). */
  guardarDelServidor(usuarioId: string, pedido: PedidoApp): Promise<void>;
  borrar(usuarioId: string, clave: string): Promise<void>;
  /** D-89: al eliminar la cuenta. */
  borrarDeCuenta(usuarioId: string): Promise<void>;
}

/** API de pedidos (docs/contrato-api/pedidos.md). Requiere conexión. */
export interface ApiPedidos {
  /** `POST /pedidos` (idempotente por `idCambio`). */
  crear(solicitud: SolicitudPedido): Promise<PedidoServidor>;
  /** `GET /pedidos`: los míos, del más nuevo al más viejo. */
  listar(): Promise<PedidoServidor[]>;
  /** `PATCH /pedidos/{id}` (D-116): cantidad 0 quita la línea. Idempotente por `idCambio`. */
  modificar(id: string, idCambio: string, lineas: readonly { id: string; cantidad: number }[]): Promise<PedidoServidor>;
  /** `POST /pedidos/{id}/cancelar`. */
  cancelar(id: string, idCambio: string, motivo: string | null): Promise<PedidoServidor>;
}

/** Lo que pedidos necesita del carrito (módulo `carrito`). */
export interface CarritoParaPedidos {
  /** Las líneas disponibles de las dos secciones, con su precio actual (D-95). */
  lineasParaPedir(usuarioId: string): Promise<LineaParaPedir[]>;
  /** APP-05: las sentencias que quitan del carrito lo que se acaba de pedir. */
  sentenciasQuitar(usuarioId: string, lineas: readonly LineaParaPedir[]): readonly SentenciaSql[];
  /**
   * APP-02: devuelve lo pedido al carrito y dice qué líneas volvieron, en el mismo orden. Una línea
   * que ya no está disponible no vuelve. Repetirlo no suma otra vez.
   */
  devolver(usuarioId: string, lineas: SolicitudPedido['lineas']): Promise<readonly boolean[]>;
}
