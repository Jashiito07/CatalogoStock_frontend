import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import { ErrorSinConexion } from '../../../compartido/dominio/error-api';
import { API_TIENDA } from '../../../usuarios/usuarios.providers';
import { GestionCatalogos } from '../../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { IndiceEncargo } from '../../aplicacion/casos-uso/indice-encargo.caso-uso';
import { API_CATALOGOS } from '../../catalogos.providers';
import { CatalogoDescargado } from '../../dominio/catalogo';
import { CodigoEncargo } from '../../dominio/codigo-encargo';
import { BotonColocado, BotonPedir, botonesDePagina, colocarBotones } from '../../dominio/pedir-revista';
import { PaginaRevista, TamanioPagina, tituloRevista, totalRevista } from '../../dominio/revista';

/** REV2: una revista de otra marca para las pestañas de arriba («Yanbal», «Leonisa»…). */
export interface PestanaMarca {
  readonly id: string;
  readonly marca: string;
}

export type CargaRevista = 'cargando' | 'lista' | 'noLista' | 'sinConexion' | 'error';

/** Cuántas páginas grandes se guardan en memoria a la vez (las más recientes). */
export const MAXIMO_PAGINAS_EN_MEMORIA = 16;
/** Miniaturas que se piden a la vez. */
const MINIATURAS_A_LA_VEZ = 4;

const clave = (numero: number, tamanio: TamanioPagina) => `${numero}-${tamanio}`;

/** Solo las URL `blob:` ocupan memoria; las de páginas guardadas apuntan a un archivo. */
function liberar(url: string): void {
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

/**
 * Estado del visor de la revista (D-119, parte C). Pide el índice de páginas y el nombre de
 * «Mi negocio», y descarga cada imagen con la sesión como `blob:` (una etiqueta `<img>` no
 * puede mandar el token). Las imágenes se liberan al salir del visor.
 *
 * Parte E: si la revista está guardada en el celular, las páginas salen de sus archivos, con o
 * sin conexión, y no se gastan datos.
 */
@Injectable()
export class EstadoRevista {
  private readonly api = inject(API_CATALOGOS);
  private readonly tienda = inject(API_TIENDA);
  private readonly indice = inject(IndiceEncargo);
  private readonly gestion = inject(GestionCatalogos);

  readonly carga = signal<CargaRevista>('cargando');
  readonly paginas = signal<readonly PaginaRevista[]>([]);
  readonly total = computed(() => this.paginas().length);
  private readonly nombreComercial = signal<string | null>(null);
  /** Datos del catálogo para el encabezado; `null` hasta que lleguen. */
  readonly catalogo = signal<{ readonly nombre: string } | null>(null);
  /** Parte E: la revista guardada en el celular, o `null` si se ve en línea. */
  readonly guardada = signal<CatalogoDescargado | null>(null);
  readonly titulo = computed(() => tituloRevista(this.nombreComercial()));
  /** D-119, parte D: los códigos del catálogo guardados en el celular (para los botones «Pedir»). */
  readonly codigos = signal<readonly CodigoEncargo[]>([]);
  private readonly botonesPorPagina = computed(() => {
    const porPagina = new Map<number, CodigoEncargo[]>();
    for (const codigo of this.codigos()) {
      // D-138: también en las otras páginas donde aparece el código.
      for (const pagina of [codigo.pagina, ...(codigo.ubicaciones ?? []).map((u) => u.pagina)]) {
        const lista = porPagina.get(pagina);
        if (lista) lista.push(codigo);
        else porPagina.set(pagina, [codigo]);
      }
    }
    return new Map([...porPagina].map(([pagina, codigos]) => [pagina, botonesDePagina(codigos, pagina)]));
  });
  private readonly colocadosPorPagina = computed(
    () => new Map([...this.botonesPorPagina()].map(([pagina, botones]) => [pagina, colocarBotones(botones)])),
  );
  /** REV2: las revistas listas de cada marca, para las pestañas de arriba. */
  readonly pestanas = signal<readonly PestanaMarca[]>([]);

  /** URL `blob:` de cada imagen ya descargada, por `<numero>-<tamaño>`. */
  private readonly imagenes = signal<ReadonlyMap<string, string>>(new Map());
  private readonly fallidas = signal<ReadonlySet<string>>(new Set());
  private readonly enCurso = new Map<string, Promise<void>>();
  /** Orden de uso de las páginas grandes, para liberar las más viejas. */
  private readonly usoGrandes: string[] = [];
  private catalogoId = '';
  /** Descarga del índice de códigos al abrir la revista (para buscar por código). */
  private indiceAlDia: Promise<unknown> = Promise.resolve();
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      for (const url of this.imagenes().values()) liberar(url);
    });
  }

  async cargar(catalogoId: string): Promise<void> {
    if (this.catalogoId !== catalogoId) this.olvidar();
    this.catalogoId = catalogoId;
    this.carga.set('cargando');
    // Se pregunta antes de guardar el índice: son miles de códigos y la base del celular atiende en orden.
    const consultaGuardada = this.gestion.revistaGuardada(catalogoId).catch(() => null);
    // La revista se ve con conexión: se aprovecha para traer el índice de códigos al día.
    this.indiceAlDia = this.indice.actualizar().catch(() => null);
    void this.leerCodigos(catalogoId);
    // El nombre es solo para el encabezado: si falla, la revista se ve igual.
    void this.tienda
      .nombreComercial()
      .then((nombre) => this.nombreComercial.set(nombre))
      .catch(() => undefined);
    void this.api
      .listar()
      .then((catalogos) => {
        const remoto = catalogos.find((c) => c.id === catalogoId);
        if (remoto) this.catalogo.set(remoto);
        this.pestanas.set(
          catalogos
            .filter((c) => c.id === catalogoId || totalRevista(c.paginas) !== null)
            .map((c) => ({ id: c.id, marca: c.marca.nombre })),
        );
      })
      .catch(() => undefined);
    const guardada = await consultaGuardada;
    if (guardada !== null && guardada.paginas !== null) {
      this.guardada.set(guardada);
      if (this.catalogo() === null) this.catalogo.set(guardada);
      this.paginas.set(
        Array.from({ length: guardada.paginas }, (_, i) => ({ numero: i + 1, url: '', urlMiniatura: '' })),
      );
      this.carga.set('lista');
      return;
    }
    try {
      const indice = await this.api.listarPaginas(catalogoId);
      if (indice.estado !== 'LISTA' || indice.paginas.length === 0) {
        this.carga.set('noLista');
        return;
      }
      this.paginas.set([...indice.paginas].sort((a, b) => a.numero - b.numero));
      this.carga.set('lista');
    } catch (error) {
      this.carga.set(error instanceof ErrorSinConexion ? 'sinConexion' : 'error');
    }
  }

  /**
   * D-176: deslizar hacia abajo trae los códigos (botones, nombres y precios) sin quitar las páginas
   * de la pantalla, y vuelve a pedir las que habían fallado.
   */
  async refrescar(): Promise<boolean> {
    this.fallidas.set(new Set());
    const descarga = this.indice.actualizar().catch(() => null);
    this.indiceAlDia = descarga;
    await this.leerCodigos(this.catalogoId);
    return (await descarga) !== null;
  }

  /** REV2: al pasar a la revista de otra marca se sueltan las imágenes y los códigos de la anterior. */
  private olvidar(): void {
    for (const url of this.imagenes().values()) liberar(url);
    this.imagenes.set(new Map());
    this.fallidas.set(new Set());
    this.enCurso.clear();
    this.usoGrandes.length = 0;
    this.codigos.set([]);
    this.guardada.set(null);
    this.paginas.set([]);
    this.catalogo.set(null);
  }

  imagen(numero: number, tamanio: TamanioPagina): string | null {
    return this.imagenes().get(clave(numero, tamanio)) ?? null;
  }

  fallo(numero: number, tamanio: TamanioPagina): boolean {
    return this.fallidas().has(clave(numero, tamanio));
  }

  /** Descarga una imagen si todavía no está (y no se está descargando). */
  pedir(numero: number, tamanio: TamanioPagina): Promise<void> {
    const k = clave(numero, tamanio);
    if (this.imagenes().has(k)) {
      if (tamanio === 'grande') this.marcarUso(k);
      return Promise.resolve();
    }
    // Una imagen que falló espera a que la persona toque «Reintentar».
    if (this.fallidas().has(k)) return Promise.resolve();
    const pendiente = this.enCurso.get(k);
    if (pendiente) return pendiente;
    const pagina = this.paginas().find((p) => p.numero === numero);
    if (!pagina) return Promise.resolve();
    const tarea = this.urlImagen(pagina, tamanio)
      .then((url) => {
        if (this.destruido) {
          liberar(url);
          return;
        }
        this.imagenes.update((m) => new Map(m).set(k, url));
        this.fallidas.update((f) => {
          const copia = new Set(f);
          copia.delete(k);
          return copia;
        });
        if (tamanio === 'grande') this.marcarUso(k);
      })
      .catch(() => {
        this.fallidas.update((f) => new Set(f).add(k));
      })
      .finally(() => this.enCurso.delete(k));
    this.enCurso.set(k, tarea);
    return tarea;
  }

  /** Vuelve a intentar una imagen que falló. */
  reintentar(numero: number, tamanio: TamanioPagina): Promise<void> {
    this.fallidas.update((f) => {
      const copia = new Set(f);
      copia.delete(clave(numero, tamanio));
      return copia;
    });
    return this.pedir(numero, tamanio);
  }

  /** Descarga las miniaturas empezando cerca de `desde`, de pocas en pocas. */
  async pedirMiniaturas(desde: number): Promise<void> {
    const orden = this.paginas()
      .map((p) => p.numero)
      .sort((a, b) => Math.abs(a - desde) - Math.abs(b - desde));
    for (let i = 0; i < orden.length && !this.destruido; i += MINIATURAS_A_LA_VEZ) {
      await Promise.all(orden.slice(i, i + MINIATURAS_A_LA_VEZ).map((n) => this.pedir(n, 'miniatura')));
    }
  }

  /** Los botones «Pedir» de una página (vacío si sus códigos no tienen zona). */
  botones(numero: number): readonly BotonPedir[] {
    return this.botonesPorPagina().get(numero) ?? [];
  }

  /** REV2: los botones de una página con su sitio, sin chocar entre sí. */
  colocados(numero: number): readonly BotonColocado[] {
    return this.colocadosPorPagina().get(numero) ?? [];
  }

  /** Lee los códigos guardados y, cuando termina la descarga del índice, los vuelve a leer. */
  private async leerCodigos(catalogoId: string): Promise<void> {
    const leer = async () => {
      try {
        const codigos = await this.indice.delCatalogo(catalogoId);
        if (!this.destruido && this.catalogoId === catalogoId) this.codigos.set(codigos);
      } catch {
        // Sin índice en el celular la revista se ve igual, solo sin botones «Pedir».
      }
    };
    await leer();
    await this.indiceAlDia;
    await leer();
  }

  /** Página donde está un código de este catálogo, según el índice guardado en el celular. */
  async paginaDeCodigo(texto: string): Promise<number | null> {
    const pagina = await this.indice.paginaDeCodigo(this.catalogoId, texto);
    if (pagina !== null) return pagina;
    // Puede que el índice todavía se esté descargando: se espera y se busca otra vez.
    await this.indiceAlDia;
    return this.indice.paginaDeCodigo(this.catalogoId, texto);
  }

  /** Archivo guardado en el celular (parte E) o imagen descargada con la sesión. */
  private async urlImagen(pagina: PaginaRevista, tamanio: TamanioPagina): Promise<string> {
    const guardada = this.guardada();
    if (guardada) return this.gestion.urlPaginaGuardada(guardada, pagina.numero, tamanio);
    const blob = await this.api.imagenPagina(tamanio === 'grande' ? pagina.url : pagina.urlMiniatura);
    return URL.createObjectURL(blob);
  }

  private marcarUso(k: string): void {
    const i = this.usoGrandes.indexOf(k);
    if (i >= 0) this.usoGrandes.splice(i, 1);
    this.usoGrandes.push(k);
    while (this.usoGrandes.length > MAXIMO_PAGINAS_EN_MEMORIA) {
      const vieja = this.usoGrandes.shift();
      if (vieja === undefined) break;
      const url = this.imagenes().get(vieja);
      if (url) liberar(url);
      this.imagenes.update((m) => {
        const copia = new Map(m);
        copia.delete(vieja);
        return copia;
      });
    }
  }
}
