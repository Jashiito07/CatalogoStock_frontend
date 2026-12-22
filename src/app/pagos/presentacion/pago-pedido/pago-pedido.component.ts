import { ChangeDetectionStrategy, Component, computed, ElementRef, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { FileSelectEvent, FileUpload } from 'primeng/fileupload';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';

import { REDUCTOR_IMAGEN } from '../../../compartido/compartido.providers';
import { Dinero } from '../../../compartido/dominio/dinero';
import { INTENTOS_COMPROBANTE } from '../../../compartido/dominio/reducir-imagen';
import { EstadoPedido } from '../../../pedidos/dominio/pedido';
import { GestionPagos, mensajeDeErrorDePago } from '../../aplicacion/gestion-pagos';
import {
  ACEPTA_COMPROBANTE,
  CuentaBancaria,
  etapaPago,
  etiquetaEstadoPago,
  etiquetaTipoCuenta,
  hoyEnEcuador,
  MENSAJE_MONTO,
  normalizarMonto,
  PagoServidor,
  TAMANIO_MAXIMO_COMPROBANTE,
  validarComprobante,
  validarFecha,
  validarReferencia,
} from '../../dominio/pago';

interface ErroresFormulario {
  readonly monto: string | null;
  readonly fecha: string | null;
  readonly referencia: string | null;
  readonly comprobante: string | null;
}

interface AvisoPago {
  readonly severidad: 'info' | 'success' | 'warn' | 'error';
  readonly icono: string;
  readonly prueba: string;
  readonly texto: string;
  readonly detalle: string | null;
}

const SIN_ERRORES: ErroresFormulario = { monto: null, fecha: null, referencia: null, comprobante: null };

/** Mismo formato que el resto del detalle del pedido («$25.00»). */
function formatear(texto: string): string {
  try {
    return `$${Dinero.desdeTexto(texto).aTexto()}`;
  } catch {
    return texto;
  }
}

/**
 * Sección «Pago» del detalle del pedido (F7; RF-PAG-01 a RF-PAG-05; contrato pagos.md). Muestra el
 * paso que corresponde al estado oficial: elegir transferencia, ver las cuentas y registrar el
 * comprobante, esperar la verificación del Vendedor (RN-01: el comprobante no confirma el pago) o
 * reintentar tras un rechazo (PA-05). Todo requiere conexión.
 */
@Component({
  selector: 'app-pago-pedido',
  imports: [FormsModule, ButtonDirective, Card, FileUpload, InputText, Message, Tag],
  templateUrl: './pago-pedido.component.html',
  styleUrl: './pago-pedido.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagoPedidoComponent {
  private readonly gestion = inject(GestionPagos);
  private readonly mensajes = inject(MessageService);
  private readonly cargador = viewChild<FileUpload>('cargador');
  private readonly reductor = inject(REDUCTOR_IMAGEN);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  /** D-146: mientras se reduce una foto pesada. */
  protected readonly preparando = signal(false);

  readonly idPedido = input.required<string | null>();
  readonly estado = input.required<EstadoPedido>();
  readonly enRevision = input(false);
  /** Avisa que el estado del pedido cambió en el servidor (la pantalla sincroniza). */
  readonly cambiado = output<void>();

  protected readonly acepta = ACEPTA_COMPROBANTE;
  protected readonly tamanioMaximo = TAMANIO_MAXIMO_COMPROBANTE;
  protected readonly etiquetaTipo = etiquetaTipoCuenta;
  protected readonly etiquetaEstado = etiquetaEstadoPago;
  protected readonly formatear = formatear;

  protected readonly etapa = computed(() => etapaPago(this.estado(), this.enRevision()));
  protected readonly cuentas = signal<readonly CuentaBancaria[]>([]);
  protected readonly total = signal<string | null>(null);
  protected readonly pagos = signal<readonly PagoServidor[]>([]);
  protected readonly ultimo = computed<PagoServidor | null>(() => this.pagos().at(0) ?? null);

  /** El aviso del paso actual (uno solo, que cambia de texto). */
  /** D-189: el pago que quedó por devolver, o ya resuelto, al cancelar el pedido. */
  private readonly devolucion = computed(() => this.pagos().find((p) => p.devolucion) ?? null);

  protected readonly aviso = computed<AvisoPago | null>(() => {
    const ultimo = this.ultimo();
    switch (this.etapa()) {
      case 'ESPERA_REVISION':
        return {
          severidad: 'info',
          icono: 'pi pi-clock',
          prueba: 'pago-espera-revision',
          texto: 'Podrás pagar cuando tu vendedor responda la revisión de tu pedido.',
          detalle: null,
        };
      case 'VERIFICANDO':
        return {
          severidad: 'info',
          icono: 'pi pi-hourglass',
          prueba: 'pago-verificando',
          texto: 'Recibimos tu comprobante. Tu vendedor confirmará el pago cuando vea la transferencia en su cuenta.',
          // D-123: el monto distinto se acepta, pero se avisa.
          detalle:
            ultimo !== null && !ultimo.montoCoincide
              ? `El monto que registraste (${formatear(ultimo.monto)}) no coincide con el total (${formatear(ultimo.totalPedido)}). Tu vendedor lo revisará.`
              : null,
        };
      case 'RECHAZADO':
        return {
          severidad: 'error',
          icono: 'pi pi-times-circle',
          prueba: 'pago-rechazado',
          texto: `Tu vendedor rechazó el pago${ultimo?.motivoRechazo ? `: «${ultimo.motivoRechazo}».` : '.'} Puedes volver a pagar o cancelar el pedido.`,
          detalle: null,
        };
      case 'PAGADO':
        return {
          severidad: 'success',
          icono: 'pi pi-check-circle',
          prueba: 'pago-confirmado',
          texto: 'Tu vendedor confirmó el pago.',
          detalle: null,
        };
      case 'CANCELADO':
        return this.avisoDevolucion();
      default:
        return null;
    }
  });
  protected readonly cargando = signal(false);
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly monto = signal('');
  protected readonly fecha = signal(hoyEnEcuador(new Date()));
  protected readonly hoy = hoyEnEcuador(new Date());
  protected readonly referencia = signal('');
  protected readonly archivo = signal<File | null>(null);
  protected readonly errores = signal<ErroresFormulario>(SIN_ERRORES);

  constructor() {
    effect(() => {
      const id = this.idPedido();
      const etapa = this.etapa();
      untracked(() => {
        if (id !== null && etapa !== 'SIN_PAGO' && etapa !== 'ESPERA_REVISION' && etapa !== 'ELEGIR') {
          void this.cargar(id);
        }
      });
    });
  }

  private avisoDevolucion(): AvisoPago | null {
    const pago = this.devolucion();
    if (pago === null) return null;
    const monto = formatear(pago.monto);
    const base = { prueba: 'pago-devolucion', detalle: null };
    switch (pago.devolucion) {
      case 'PENDIENTE':
        return {
          ...base,
          severidad: 'info',
          icono: 'pi pi-hourglass',
          texto: `Tu pedido se canceló. Tu vendedor revisará tu pago de ${monto} y, si el dinero llegó, te lo devolverá.`,
        };
      case 'DEVUELTO':
        return {
          ...base,
          severidad: 'success',
          icono: 'pi pi-check-circle',
          texto: `Tu vendedor registró que te devolvió ${monto}.`,
        };
      default:
        return {
          ...base,
          severidad: 'info',
          icono: 'pi pi-info-circle',
          texto: `Tu vendedor indicó que tu transferencia de ${monto} no llegó a su cuenta. Si no es así, escríbele.`,
        };
    }
  }

  private async cargar(idPedido: string): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [pagos, datos] = await Promise.all([
        this.gestion.historial(idPedido),
        this.etapa() === 'PAGADO' || this.etapa() === 'CANCELADO' ? Promise.resolve(null) : this.gestion.transferencia(idPedido),
      ]);
      this.pagos.set(pagos);
      if (datos !== null) {
        this.cuentas.set(datos.cuentas);
        this.total.set(datos.total);
        if (this.monto() === '') this.monto.set(datos.total);
      }
    } catch (error) {
      this.error.set(mensajeDeErrorDePago(error));
    } finally {
      this.cargando.set(false);
    }
  }

  /** RF-PAG-01 / CA-24 (y PA-05 al reintentar): Pendiente de pago con las cuentas del Vendedor. */
  protected async pagarPorTransferencia(): Promise<void> {
    const id = this.idPedido();
    if (id === null || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    try {
      this.cuentas.set(await this.gestion.elegirTransferencia(id));
      this.monto.set('');
      this.cambiado.emit();
    } catch (error) {
      this.error.set(mensajeDeErrorDePago(error));
    } finally {
      this.enviando.set(false);
    }
  }

  protected async alSeleccionar(evento: FileSelectEvent): Promise<void> {
    const [elegido] = Array.from(evento.currentFiles ?? evento.files ?? []);
    this.cargador()?.clear();
    let archivo = elegido;
    if (elegido !== undefined) {
      this.preparando.set(true);
      try {
        // D-146: una foto de más de 5 MB se reduce a JPEG legible aquí mismo (un PDF no se toca).
        archivo = await this.reductor.reducir(elegido, {
          maxBytes: TAMANIO_MAXIMO_COMPROBANTE,
          formato: 'image/jpeg',
          intentos: INTENTOS_COMPROBANTE,
        });
      } finally {
        this.preparando.set(false);
      }
    }
    const problema = validarComprobante(archivo ?? null);
    this.errores.update((e) => ({ ...e, comprobante: problema }));
    this.archivo.set(problema === null ? (archivo ?? null) : null);
  }

  protected quitarArchivo(): void {
    this.archivo.set(null);
  }

  /** RF-PAG-03 / RF-PAG-04 / CA-25: queda en revisión; nunca confirma el pago (RN-01). */
  protected async enviar(): Promise<void> {
    const id = this.idPedido();
    if (id === null || this.enviando()) return;
    const monto = normalizarMonto(this.monto());
    const archivo = this.archivo();
    const errores: ErroresFormulario = {
      monto: monto === null ? MENSAJE_MONTO : null,
      fecha: validarFecha(this.fecha(), new Date()),
      referencia: validarReferencia(this.referencia()),
      comprobante: validarComprobante(archivo),
    };
    this.errores.set(errores);
    if (monto === null || archivo === null || Object.values(errores).some((e) => e !== null)) return;
    this.enviando.set(true);
    this.error.set(null);
    try {
      const pago = await this.gestion.registrar(id, {
        monto,
        fecha: this.fecha(),
        referencia: this.referencia().trim(),
        comprobante: archivo,
        nombreComprobante: archivo.name,
      });
      this.pagos.update((pagos) => [pago, ...pagos.filter((p) => p.id !== pago.id)]);
      this.archivo.set(null);
      this.referencia.set('');
      this.mensajes.add({
        severity: 'success',
        summary: 'Comprobante enviado',
        detail: 'Tu vendedor confirmará el pago cuando vea la transferencia.',
        life: 4000,
      });
      this.cambiado.emit();
    } catch (error) {
      this.error.set(mensajeDeErrorDePago(error));
    } finally {
      this.enviando.set(false);
    }
  }

  protected async copiar(cuenta: CuentaBancaria): Promise<void> {
    const copiado = (await this.copiarConPortapapeles(cuenta.numero)) || this.copiarConSeleccion(cuenta.numero);
    if (copiado) {
      this.mensajes.add({ severity: 'info', summary: 'Número copiado', detail: cuenta.banco, life: 2500 });
    } else {
      this.mensajes.add({ severity: 'warn', summary: 'No se pudo copiar', detail: 'Escríbelo a mano.', life: 3000 });
    }
  }

  /** La forma moderna solo existe con HTTPS o en la app instalada (contexto seguro). */
  private async copiarConPortapapeles(texto: string): Promise<boolean> {
    try {
      if (navigator.clipboard === undefined) return false;
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Respaldo para páginas sin HTTPS (por ejemplo, la prueba por Wi-Fi en http://192.168…): copia
   * seleccionando el texto en un campo oculto, como hace el navegador con «Copiar».
   */
  private copiarConSeleccion(texto: string): boolean {
    const documento = this.elemento.nativeElement.ownerDocument;
    const campo = documento.createElement('textarea');
    campo.value = texto;
    campo.setAttribute('readonly', '');
    campo.style.position = 'fixed';
    campo.style.opacity = '0';
    campo.style.fontSize = '16px';
    documento.body.append(campo);
    try {
      campo.focus();
      campo.select();
      campo.setSelectionRange(0, texto.length);
      // `execCommand` está en desuso, pero es el único respaldo en páginas sin HTTPS.
      return documento.execCommand('copy');
    } catch {
      return false;
    } finally {
      campo.remove();
    }
  }

  protected tamanio(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
