import { ChangeDetectionStrategy, Component, computed, effect, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Panel } from 'primeng/panel';
import { Select } from 'primeng/select';

import { EtiquetaEstadoComponent } from '../../compartido/presentacion/etiqueta-estado/etiqueta-estado.component';
import { HojaProductoComponent } from '../../compartido/presentacion/hoja-producto/hoja-producto.component';
import { VistaProducto } from '../../compartido/presentacion/vistas';
import { BuscarPorCodigo } from '../../productos/aplicacion/casos-uso/buscar-por-codigo.caso-uso';
import { Marca } from '../../productos/dominio/marca';
import { normalizarCodigo } from '../../productos/dominio/producto';
import { aVistaProducto } from '../../productos/presentacion/vista-producto';
import { AccionesProducto } from './acciones-producto';

type Busqueda =
  | { readonly tipo: 'inicial' }
  | { readonly tipo: 'buscando' }
  | { readonly tipo: 'encontrado'; readonly producto: VistaProducto; readonly codigo: string }
  | { readonly tipo: 'no-encontrado'; readonly codigo: string; readonly marca: string }
  | { readonly tipo: 'error' };

/**
 * D-90: «Agregar por código». El Cliente elige la marca, escribe el código que ve en el
 * catálogo impreso o PDF y confirma el producto antes de agregarlo. Sin conexión usa el
 * catálogo descargado. No cambia de marca sola si el código es de otra.
 */
@Component({
  selector: 'app-agregar-por-codigo',
  imports: [
    FormsModule,
    ButtonDirective,
    InputText,
    Message,
    Panel,
    Select,
    EtiquetaEstadoComponent,
    HojaProductoComponent,
  ],
  templateUrl: './agregar-por-codigo.component.html',
  styleUrl: './agregar-por-codigo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgregarPorCodigoComponent implements OnInit {
  private readonly buscador = inject(BuscarPorCodigo);
  protected readonly acciones = inject(AccionesProducto);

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

  protected readonly marcas = signal<Marca[]>([]);
  protected readonly marcaId = signal<string | null>(null);
  protected readonly codigo = signal('');
  protected readonly busqueda = signal<Busqueda>({ tipo: 'inicial' });
  protected readonly hojaAbierta = signal(false);
  protected readonly puedeBuscar = computed(
    () => this.marcaId() !== null && normalizarCodigo(this.codigo()) !== '',
  );

  async ngOnInit(): Promise<void> {
    try {
      const marcas = await this.buscador.marcas();
      this.marcas.set([...marcas]);
      if (marcas.length === 1) this.marcaId.set(marcas[0]?.id ?? null);
    } catch {
      this.marcas.set([]);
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

  protected async buscar(): Promise<void> {
    const marcaId = this.marcaId();
    const codigo = normalizarCodigo(this.codigo());
    if (marcaId === null || codigo === '' || this.busqueda().tipo === 'buscando') return;
    this.busqueda.set({ tipo: 'buscando' });
    try {
      const producto = await this.buscador.ejecutar(marcaId, codigo);
      this.busqueda.set(
        producto === null
          ? {
              tipo: 'no-encontrado',
              codigo,
              marca: this.marcas().find((m) => m.id === marcaId)?.nombre ?? 'esta marca',
            }
          : { tipo: 'encontrado', producto: aVistaProducto(producto), codigo },
      );
    } catch {
      this.busqueda.set({ tipo: 'error' });
    }
  }

  protected async agregar(producto: VistaProducto): Promise<void> {
    await this.acciones.agregar(producto.id);
  }
}
