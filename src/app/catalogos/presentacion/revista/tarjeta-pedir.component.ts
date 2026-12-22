import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';

import { CANTIDAD_MAXIMA, CANTIDAD_MINIMA, limitarCantidad } from '../../../carrito/dominio/carrito';
import { CarritoEnPantalla } from '../../../carrito/presentacion/carrito-en-pantalla';
import { enDolares, textoDescuento } from '../../../carrito/presentacion/vista-carrito';
import {
  AVISO_POR_ENCARGO,
  CodigoEncargo,
  NOTA_DOS_POR_UNO,
  nombreConTono,
  nombreDelDosPorUno,
  otraParteDe,
  partesDelSet,
} from '../../dominio/codigo-encargo';
import { BotonPedir, etiquetaEn, fotoPropiaDe, partesDelNombre, recorteDe } from '../../dominio/pedir-revista';
import { FotoRecorteComponent } from './foto-recorte.component';
import { MuestrasTonoComponent, MuestraTono } from './muestras-tono.component';

/** Una opción de una lista desplegable de la tarjeta. */
interface OpcionLista {
  readonly etiqueta: string;
  readonly codigo: string;
}

/**
 * Tarjeta del producto al tocar «Pedir» en la revista (D-119, parte D): nombre, precio de oferta y
 * precio normal tachado, la opción (tono, color o talla), la otra parte si es un SET de
 * combinación (D-111), el 2.º si es una oferta 2x1 (D-171), la cantidad y «Agregar a mi pedido». Entra en la sección «Por encargo» del
 * carrito (D-94, D-95), también sin conexión; el servidor verifica código y precio al crear el
 * pedido (RN-07).
 */
@Component({
  selector: 'app-tarjeta-pedir',
  imports: [FormsModule, ButtonDirective, FotoRecorteComponent, InputNumber, Message, MuestrasTonoComponent, Select],
  templateUrl: './tarjeta-pedir.component.html',
  styleUrl: './tarjeta-pedir.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TarjetaPedirComponent {
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly mensajes = inject(MessageService);

  readonly boton = input.required<BotonPedir>();
  /** Todos los códigos del catálogo, para buscar la otra parte de un SET. */
  readonly codigosCatalogo = input<readonly CodigoEncargo[]>([]);
  /** REV2: la página donde está el producto (para su foto); `null` si no está descargada. */
  readonly imagenPagina = input<string | null>(null);
  /** D-177: con la revista girada, la lista del `p-select` debe abrirse dentro del marco girado. */
  readonly girada = input(false);
  /** Se agregó al pedido: la página cierra la ficha y muestra «¡Agregado con éxito!» (RNF-12). */
  readonly agregado = output<{ readonly codigo: CodigoEncargo; readonly cantidad: number }>();

  protected readonly avisoPorEncargo = AVISO_POR_ENCARGO;
  protected readonly notaDosPorUno = NOTA_DOS_POR_UNO;
  protected readonly minimo = CANTIDAD_MINIMA;
  protected readonly maximo = CANTIDAD_MAXIMA;

  /**
   * D-156: código de la opción que el Cliente tocó. Con varias opciones (color, tono, talla) ninguna
   * viene marcada: hay que elegir antes de pedir. Con una sola, ya viene elegida. Al abrir otro
   * producto se vuelve a empezar.
   */
  protected readonly codigoElegido = linkedSignal<string | null>(() => {
    const opciones = this.boton().opciones;
    return opciones.length === 1 ? opciones[0].codigo : null;
  });
  /** La opción elegida, o `null` si todavía falta elegir. */
  protected readonly seleccion = computed<CodigoEncargo | null>(
    () => this.boton().opciones.find((c) => c.codigo === this.codigoElegido()) ?? null,
  );
  /** Lo que se muestra: la opción elegida o, mientras no elige, la primera (marca, página, precio). */
  protected readonly elegido = computed<CodigoEncargo>(() => this.seleccion() ?? this.boton().opciones[0]);
  protected readonly faltaElegir = computed(() => this.seleccion() === null);
  /** D-172: las opciones con la foto de su tono; sin ella, con su color o con su nombre. */
  protected readonly muestras = computed(() => this.boton().opciones.map((c) => this.aMuestra(c)));

  private aMuestra(codigo: CodigoEncargo): MuestraTono {
    return {
      codigo: codigo.codigo,
      etiqueta: this.etiquetaDe(codigo),
      color: codigo.color ?? null,
      // La foto está en la página del código: en otra página donde se repite, va su color.
      foto: codigo.pagina === this.boton().pagina ? (codigo.muestra ?? null) : null,
    };
  }

  /** «Berry Diva» si es una opción de este producto; el nombre completo si no tiene opciones o es otro de la oferta. */
  protected etiquetaDe(codigo: CodigoEncargo): string {
    const boton = this.boton();
    const esOpcion = boton.opciones.length > 1 && partesDelNombre(codigo.nombre).producto === boton.nombre;
    return esOpcion ? etiquetaEn(boton, codigo) : codigo.nombre;
  }

  protected readonly etiquetaElegida = computed(() => etiquetaEn(this.boton(), this.elegido()));
  protected readonly recorte = computed(() => recorteDe(this.boton(), this.seleccion() ?? undefined));
  protected readonly propia = computed(() => fotoPropiaDe(this.boton(), this.seleccion() ?? undefined));

  /**
   * El código tal como está en su página principal: en otra página donde se repite (D-138) cambia su
   * `pagina`, y la oferta 2x1 se reconoce por la página (D-171).
   */
  private readonly original = computed<CodigoEncargo>(() => {
    const { catalogoId, codigo } = this.elegido();
    return (
      this.codigosCatalogo().find((c) => c.catalogoId === catalogoId && c.codigo === codigo) ?? this.elegido()
    );
  });
  protected readonly esDosPorUno = computed(() => this.elegido().dosPorUno && this.elegido().combinacion === null);

  /** D-111, D-171: la otra parte del SET o los productos de la oferta 2x1 (vacío si se pide solo). */
  protected readonly otrasPartes = computed<readonly CodigoEncargo[]>(() => {
    const otras = otraParteDe(this.original(), this.codigosCatalogo());
    return this.esDosPorUno() && otras.length === 0 ? [this.original()] : otras;
  });
  /** D-171: para elegir el 2.º: primero las opciones de este producto y luego los demás de la oferta. */
  protected readonly muestrasSegundo = computed(() => {
    if (!this.esDosPorUno()) return [];
    const orden = this.boton().opciones.map((c) => c.codigo);
    const puesto = (c: CodigoEncargo) => (orden.includes(c.codigo) ? orden.indexOf(c.codigo) : orden.length);
    return [...this.otrasPartes()].sort((a, b) => puesto(a) - puesto(b)).map((c) => this.aMuestra(c));
  });
  protected readonly opcionesOtraParte = computed<OpcionLista[]>(() =>
    this.otrasPartes().map((c) => ({ etiqueta: `${c.nombre} · Código ${c.codigo} · Pág. ${c.pagina}`, codigo: c.codigo })),
  );
  /** La otra parte elegida; si solo hay una opción, ya viene elegida (D-111, D-156). */
  protected readonly codigoOtraParte = linkedSignal<readonly CodigoEncargo[], string | null>({
    source: this.otrasPartes,
    computation: (otras, anterior) => {
      if (otras.length === 1) return otras[0].codigo;
      // Al cambiar el 1.º de la oferta, el 2.º ya elegido se queda.
      return otras.find((c) => c.codigo === anterior?.value)?.codigo ?? null;
    },
  });
  protected readonly otraParte = computed(
    () => this.otrasPartes().find((c) => c.codigo === this.codigoOtraParte()) ?? null,
  );
  protected readonly esSet = computed(() => this.elegido().combinacion !== null);

  /** D-171: el precio de la oferta por la cantidad: los dos productos se cobran una vez. */
  protected readonly totalOferta = computed(() => enDolares(this.elegido().precio.multiplicar(this.cantidad())));

  protected readonly precio = computed(() => enDolares(this.elegido().precio));
  protected readonly precioNormal = computed(() => {
    const normal = this.elegido().precioNormal;
    return normal === null ? null : enDolares(normal);
  });
  protected readonly descuento = computed(() => textoDescuento(this.elegido().precioNormal, this.elegido().precio));
  /** D-103: lo que incluye un set con un solo código. */
  protected readonly partes = computed(() => partesDelSet(this.elegido().nombre));

  protected readonly cantidad = linkedSignal<BotonPedir, number>({
    source: this.boton,
    computation: () => CANTIDAD_MINIMA,
  });
  protected readonly ocupado = signal(false);
  protected readonly puedeAgregar = computed(
    () => !this.ocupado() && !this.faltaElegir() && ((!this.esSet() && !this.esDosPorUno()) || this.otraParte() !== null),
  );

  protected cambiarCantidad(valor: number | string | null): void {
    this.cantidad.set(limitarCantidad(Number(valor)));
  }

  protected async agregar(): Promise<void> {
    if (!this.puedeAgregar()) return;
    this.ocupado.set(true);
    try {
      const resultado = await this.carrito.agregarEncargo(
        this.original(),
        this.esSet() || this.esDosPorUno() ? this.otraParte() : null,
        this.cantidad(),
      );
      if (resultado === 'maximo') {
        this.mensajes.add({
          severity: 'warn',
          summary: 'Llegaste al máximo',
          detail: `Puedes pedir hasta ${CANTIDAD_MAXIMA} unidades de cada producto.`,
          life: 4000,
        });
        return;
      }
      // RNF-12: la página muestra «¡Agregado con éxito!»; el contador de «Mi pedido» se actualiza solo.
      const segundo = this.esDosPorUno() ? this.otraParte() : null;
      const nombre = segundo === null ? nombreConTono(this.elegido()) : nombreDelDosPorUno(this.elegido(), segundo);
      this.agregado.emit({ codigo: { ...this.elegido(), nombre }, cantidad: this.cantidad() });
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo agregar a tu pedido',
        detail: 'No se pudo guardar en el celular. Inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.ocupado.set(false);
    }
  }
}
