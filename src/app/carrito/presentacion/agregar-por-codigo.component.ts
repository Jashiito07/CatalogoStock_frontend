import { ChangeDetectionStrategy, Component, computed, effect, inject, input, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Panel } from 'primeng/panel';
import { Select } from 'primeng/select';

import { IndiceEncargo } from '../../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { MarcaConIndice } from '../../catalogos/aplicacion/puertos/indice-encargo.puerto';
import {
  AVISO_POR_ENCARGO,
  CodigoEncargo,
  NOTA_DOS_POR_UNO,
  partesDelSet,
} from '../../catalogos/dominio/codigo-encargo';
import { CANTIDAD_MAXIMA } from '../dominio/carrito';
import { CarritoEnPantalla } from './carrito-en-pantalla';
import { enDolares, textoDescuento } from './vista-carrito';

/** Lo que se muestra de un código encontrado. */
export interface VistaCodigo {
  readonly codigo: CodigoEncargo;
  readonly precio: string;
  readonly precioNormal: string | null;
  readonly descuento: string | null;
  /** D-103: lo que incluye un set con un solo código. */
  readonly partes: readonly string[];
}

type Busqueda =
  | { readonly tipo: 'inicial' }
  | { readonly tipo: 'buscando' }
  | { readonly tipo: 'encontrado'; readonly vista: VistaCodigo }
  | {
      readonly tipo: 'set';
      readonly vista: VistaCodigo;
      readonly opciones: readonly CodigoEncargo[];
    }
  | { readonly tipo: 'no-encontrado'; readonly codigo: string; readonly marca: string }
  | { readonly tipo: 'invalido' }
  | { readonly tipo: 'error' };

function aVista(codigo: CodigoEncargo): VistaCodigo {
  return {
    codigo,
    precio: enDolares(codigo.precio),
    precioNormal: codigo.precioNormal === null ? null : enDolares(codigo.precioNormal),
    descuento: textoDescuento(codigo.precioNormal, codigo.precio),
    partes: partesDelSet(codigo.nombre),
  };
}

/**
 * F5b / D-91: «Agregar por código» para pedir **por encargo** lo que está en el PDF de la marca.
 * El Cliente elige la marca y escribe el código; la app lo busca en el índice descargado (también
 * sin conexión), muestra nombre y precio y lo agrega a la sección «Por encargo» (D-94, D-95). Los
 * productos en stock no se buscan por código (D-96). En un SET de combinación pide el código de la
 * otra parte (D-111).
 */
@Component({
  selector: 'app-agregar-por-codigo',
  imports: [NgTemplateOutlet, FormsModule, ButtonDirective, InputText, Message, Panel, Select],
  templateUrl: './agregar-por-codigo.component.html',
  styleUrl: './agregar-por-codigo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgregarPorCodigoComponent implements OnInit {
  private readonly indice = inject(IndiceEncargo);
  private readonly carrito = inject(CarritoEnPantalla);
  private readonly mensajes = inject(MessageService);

  protected readonly avisoPorEncargo = AVISO_POR_ENCARGO;
  protected readonly notaDosPorUno = NOTA_DOS_POR_UNO;

  /**
   * Estado inicial: abierto si el carrito está vacío. `null` mientras el carrito carga. Solo se
   * aplica la primera vez; después lo abre y cierra la persona (no se cierra solo al agregar).
   */
  readonly abierto = input<boolean | null>(false);
  protected readonly colapsado = signal(true);
  private estadoInicialAplicado = false;

  constructor() {
    effect(() => {
      const abierto = this.abierto();
      if (this.estadoInicialAplicado || abierto === null) return;
      this.estadoInicialAplicado = true;
      this.colapsado.set(!abierto);
    });
  }

  protected readonly marcas = signal<MarcaConIndice[]>([]);
  protected readonly cargandoMarcas = signal(true);
  protected readonly marcaId = signal<string | null>(null);
  protected readonly codigo = signal('');
  protected readonly codigoOtraParte = signal('');
  protected readonly errorOtraParte = signal<string | null>(null);
  protected readonly busqueda = signal<Busqueda>({ tipo: 'inicial' });
  protected readonly ocupado = signal(false);
  protected readonly puedeBuscar = computed(() => this.marcaId() !== null && this.codigo().trim() !== '');

  async ngOnInit(): Promise<void> {
    await this.cargarMarcas();
    // Con conexión, trae el índice nuevo en segundo plano; sin conexión se usa el guardado.
    try {
      if ((await this.indice.actualizar()) !== null) await this.cargarMarcas();
    } catch {
      // Se queda el índice guardado: la búsqueda sigue funcionando.
    }
  }

  private async cargarMarcas(): Promise<void> {
    try {
      const marcas = await this.indice.marcas();
      this.marcas.set(marcas);
      const elegida = this.marcaId();
      if (elegida !== null && !marcas.some((m) => m.id === elegida)) this.marcaId.set(null);
      if (this.marcaId() === null && marcas.length === 1) this.marcaId.set(marcas[0]?.id ?? null);
    } catch {
      this.marcas.set([]);
    } finally {
      this.cargandoMarcas.set(false);
    }
  }

  protected cambiarMarca(id: string | null): void {
    this.marcaId.set(id);
    this.busqueda.set({ tipo: 'inicial' });
  }

  protected cambiarCodigo(texto: string): void {
    this.codigo.set(texto);
    if (this.busqueda().tipo !== 'inicial') this.busqueda.set({ tipo: 'inicial' });
  }

  protected cambiarCodigoOtraParte(texto: string): void {
    this.codigoOtraParte.set(texto);
    this.errorOtraParte.set(null);
  }

  protected async buscar(): Promise<void> {
    const marcaId = this.marcaId();
    if (marcaId === null || !this.puedeBuscar() || this.busqueda().tipo === 'buscando') return;
    this.busqueda.set({ tipo: 'buscando' });
    this.codigoOtraParte.set('');
    this.errorOtraParte.set(null);
    try {
      const resultado = await this.indice.buscar(marcaId, this.codigo());
      if (resultado.tipo === 'invalido') {
        this.busqueda.set({ tipo: 'invalido' });
      } else if (resultado.tipo === 'no-encontrado') {
        this.busqueda.set({
          tipo: 'no-encontrado',
          codigo: resultado.codigo,
          marca: this.marcas().find((m) => m.id === marcaId)?.nombre ?? 'esta marca',
        });
      } else if (resultado.codigo.combinacion !== null || resultado.codigo.dosPorUno) {
        this.busqueda.set({ tipo: 'set', vista: aVista(resultado.codigo), opciones: resultado.otraParte });
      } else {
        this.busqueda.set({ tipo: 'encontrado', vista: aVista(resultado.codigo) });
      }
    } catch {
      this.busqueda.set({ tipo: 'error' });
    }
  }

  protected async agregar(codigo: CodigoEncargo): Promise<void> {
    await this.agregarAlCarrito(codigo, null);
  }

  /** D-111, D-171: busca el código de la otra parte (o el 2.º de la oferta) y agrega los dos juntos. */
  protected async agregarSet(primero: CodigoEncargo): Promise<void> {
    if (this.ocupado()) return;
    const texto = this.codigoOtraParte();
    if (texto.trim() === '') {
      this.errorOtraParte.set(
        primero.dosPorUno ? 'Escribe el código del segundo producto.' : 'Escribe el código del otro producto del SET.',
      );
      return;
    }
    try {
      const resultado = await this.indice.buscarOtraParte(primero, texto);
      if (resultado.tipo !== 'encontrado') {
        this.errorOtraParte.set(
          resultado.tipo === 'invalido'
            ? 'Escribe solo letras y números, como aparece en el catálogo.'
            : primero.dosPorUno
              ? `El código ${resultado.codigo} no es de esta oferta 2x1.`
              : `El código ${resultado.codigo} no es del otro producto de este SET.`,
        );
        return;
      }
      await this.agregarAlCarrito(primero, resultado.codigo);
    } catch {
      this.errorOtraParte.set('No se pudo buscar en el celular. Inténtalo de nuevo.');
    }
  }

  /** Tras agregar, el formulario queda listo para el siguiente código (la marca se mantiene). */
  private limpiar(): void {
    this.codigo.set('');
    this.codigoOtraParte.set('');
    this.errorOtraParte.set(null);
    this.busqueda.set({ tipo: 'inicial' });
  }

  private async agregarAlCarrito(codigo: CodigoEncargo, otraParte: CodigoEncargo | null): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const resultado = await this.carrito.agregarEncargo(codigo, otraParte);
      if (resultado !== 'maximo') this.limpiar();
      this.mensajes.add(
        resultado === 'maximo'
          ? {
              severity: 'warn',
              summary: 'Llegaste al máximo',
              detail: `Puedes pedir hasta ${CANTIDAD_MAXIMA} unidades de cada producto.`,
              life: 4000,
            }
          : {
              severity: 'success',
              summary: resultado === 'agregado' ? 'Agregado por encargo' : 'Sumaste una unidad',
              detail: 'Está en la sección «Por encargo» de tu carrito.',
              life: 3000,
            },
      );
    } catch {
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo agregar al carrito',
        detail: 'No se pudo guardar en el celular. Inténtalo de nuevo.',
        life: 5000,
      });
    } finally {
      this.ocupado.set(false);
    }
  }
}
