import { DestroyRef, inject, Injectable, signal } from '@angular/core';

import { GestionCatalogos } from '../../aplicacion/casos-uso/gestion-catalogos.caso-uso';
import { IndiceEncargo } from '../../aplicacion/casos-uso/indice-encargo.caso-uso';
import { API_CATALOGOS } from '../../catalogos.providers';
import { ElementoCatalogo } from '../../dominio/catalogo';
import { anunciaEnPortada, OfertaPortada, ofertasDelDia } from '../../dominio/portada';

/** Una lámina de la portada: la tapa de una revista o una de sus ofertas. */
export interface LaminaPortada {
  readonly id: string;
  readonly catalogo: ElementoCatalogo;
  readonly pagina: number;
  readonly oferta: OfertaPortada | null;
}

export type CargaPortada = 'cargando' | 'lista' | 'vacia' | 'sinConexion' | 'error';

/** Fotos que pasan en la portada, contando la tapa de cada revista (Jhon, 2026-12-22). */
export const LAMINAS_EN_PORTADA = 10;
/** Tarjetas en «Ofertas de la campaña». */
export const OFERTAS_EN_LISTA = 6;
/** Con un índice más viejo que esto se vuelve a descargar al abrir Inicio. */
export const VIGENCIA_INDICE_MS = 60 * 60 * 1000;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Número del día según la hora del celular (cambia a medianoche). */
function diaDeHoy(): number {
  const ahora = new Date();
  return Math.floor((ahora.getTime() - ahora.getTimezoneOffset() * 60_000) / MS_POR_DIA);
}

/**
 * Datos de la Portada viva de Inicio (D-188): revistas publicadas, ofertas del día y las páginas
 * que las ilustran. Las páginas se piden solo cuando se van a ver; si la revista está guardada en
 * el celular salen de ahí, también sin conexión (RNF-06).
 */
@Injectable()
export class EstadoPortada {
  private readonly gestion = inject(GestionCatalogos);
  private readonly indice = inject(IndiceEncargo);
  private readonly api = inject(API_CATALOGOS);

  readonly carga = signal<CargaPortada>('cargando');
  readonly laminas = signal<readonly LaminaPortada[]>([]);
  readonly ofertas = signal<readonly OfertaPortada[]>([]);

  private readonly imagenes = signal<ReadonlyMap<string, string>>(new Map());
  private readonly enCurso = new Set<string>();
  private readonly rutas = new Map<string, Promise<ReadonlyMap<number, string>>>();
  private revistas: readonly ElementoCatalogo[] = [];
  private leidoEn: string | null = null;
  private secuencia = 0;
  private destruido = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      for (const url of this.imagenes().values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    });
  }

  /** `forzar`: el Cliente deslizó para recargar. Devuelve `false` si no se pudo traer lo último. */
  async cargar(forzar = false): Promise<boolean> {
    const consulta = ++this.secuencia;
    const lista = await this.gestion.listar();
    if (consulta !== this.secuencia) return true;
    this.revistas = lista.elementos.filter((e) => e.totalPaginas !== null);
    // Las páginas que fallaron se vuelven a pedir.
    this.rutas.clear();
    if (this.revistas.length === 0) {
      this.laminas.set([]);
      this.ofertas.set([]);
      this.carga.set(lista.fallo ?? 'vacia');
      return lista.fallo === null;
    }
    await this.armar(consulta);
    let alDia = lista.fallo === null;
    if (forzar || (await this.estaViejo())) {
      alDia = (await this.indice.actualizar().catch(() => null)) !== null && alDia;
      if (consulta === this.secuencia) await this.armar(consulta);
    }
    return alDia;
  }

  /** Al volver a Inicio: la revista pudo descargar códigos nuevos (precios, fotos). */
  async revisar(): Promise<void> {
    if (this.revistas.length === 0) return;
    const actualizado = await this.indice.actualizadoEn().catch(() => null);
    if (actualizado !== this.leidoEn) await this.armar(this.secuencia);
  }

  imagen(catalogoId: string, pagina: number): string | null {
    return this.imagenes().get(`${catalogoId}:${pagina}`) ?? null;
  }

  /** Trae la imagen de una página si falta. Si no se puede, la lámina se ve con el color de la marca. */
  async pedir(catalogoId: string, pagina: number): Promise<void> {
    const clave = `${catalogoId}:${pagina}`;
    if (this.imagenes().has(clave) || this.enCurso.has(clave)) return;
    this.enCurso.add(clave);
    try {
      const url = await this.urlDe(catalogoId, pagina);
      if (url === null) return;
      if (this.destruido) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        return;
      }
      this.imagenes.update((m) => new Map(m).set(clave, url));
    } catch {
      // Sin conexión o la página no está: se queda sin imagen hasta la próxima recarga.
    } finally {
      this.enCurso.delete(clave);
    }
  }

  private async urlDe(catalogoId: string, pagina: number): Promise<string | null> {
    const guardada = await this.gestion.revistaGuardada(catalogoId).catch(() => null);
    if (guardada !== null && guardada.paginas !== null) {
      return this.gestion.urlPaginaGuardada(guardada, pagina, 'grande');
    }
    let rutas = this.rutas.get(catalogoId);
    if (!rutas) {
      rutas = this.api.listarPaginas(catalogoId).then((i) => new Map(i.paginas.map((p) => [p.numero, p.url])));
      this.rutas.set(catalogoId, rutas);
    }
    const ruta = (await rutas).get(pagina);
    return ruta === undefined ? null : URL.createObjectURL(await this.api.imagenPagina(ruta));
  }

  private async estaViejo(): Promise<boolean> {
    const fecha = await this.indice.actualizadoEn().catch(() => null);
    return fecha === null || !(Date.now() - Date.parse(fecha) < VIGENCIA_INDICE_MS);
  }

  private async armar(consulta: number): Promise<void> {
    let enPortada: OfertaPortada[] = [];
    let enLista: OfertaPortada[] = [];
    try {
      this.leidoEn = await this.indice.actualizadoEn();
      const codigos = await this.indice.todos();
      const elegir = (revistas: readonly ElementoCatalogo[], maximo: number, usadas?: ReadonlySet<string>) =>
        ofertasDelDia(codigos, revistas.map((r) => r.id), diaDeHoy(), maximo, usadas);
      enPortada = elegir(
        this.revistas.filter((r) => anunciaEnPortada(r.marca.nombre)),
        Math.max(0, LAMINAS_EN_PORTADA - this.revistas.length),
      );
      enLista = elegir(this.revistas, OFERTAS_EN_LISTA, new Set(enPortada.map((o) => o.id)));
    } catch {
      // Sin códigos guardados se ven las tapas de las revistas.
    }
    if (consulta !== this.secuencia || this.destruido) return;
    this.laminas.set(
      this.revistas.flatMap((catalogo) => [
        { id: catalogo.id, catalogo, pagina: 1, oferta: null },
        ...enPortada
          .filter((o) => o.catalogoId === catalogo.id)
          .map((oferta) => ({ id: oferta.id, catalogo, pagina: oferta.pagina, oferta })),
      ]),
    );
    this.ofertas.set(enLista);
    this.carga.set('lista');
  }
}
