import { buscarFichas, FichaIndexada, indexar } from '../dominio/busqueda';
import { Ficha } from '../dominio/ficha';
import { interpretarPregunta, MarcaConocida, Pregunta } from '../dominio/pregunta';
import {
  Respuesta,
  RESPUESTA_AYUDA,
  RESPUESTA_CON_ERROR,
  RESPUESTA_GRACIAS,
  RESPUESTA_PAGO_O_PEDIDO,
  RESPUESTA_RECOMENDACION,
  RESPUESTA_SIN_CATALOGO,
  respuestaSaludo,
  responderBusqueda,
  responderGuia,
  responderSobre,
} from '../dominio/respuesta';
import { DatosChatbot } from './puertos/datos-chatbot.puerto';

interface Indice {
  readonly version: string;
  readonly fichas: readonly FichaIndexada[];
  readonly marcas: readonly MarcaConocida[];
}

export interface Contexto {
  /** Producto elegido con «Preguntar»: todo se responde sobre él (RF-ASI-01). */
  readonly producto: Ficha | null;
  /** Producto de la respuesta anterior: solo para «¿y cuánto cuesta?». */
  readonly anterior: Ficha | null;
  /** Nombre de la cuenta, para saludar (D-182). */
  readonly nombre?: string | null;
}

/** Chatbot y asistente (F10: RF-BOT-01 a RF-BOT-03, RF-ASI-01; PA-10, D-179). Nunca falla: responde. */
export class ResponderPregunta {
  private indice: Indice | null = null;

  constructor(private readonly datos: DatosChatbot) {}

  /** El producto de la ficha desde la que se pregunta; `null` si ya no está en stock. */
  producto(id: string): Promise<Ficha | null> {
    return this.datos.producto(id).catch(() => null);
  }

  async ejecutar(texto: string, contexto: Contexto): Promise<Respuesta> {
    try {
      return await this.responder(texto, contexto);
    } catch {
      return RESPUESTA_CON_ERROR;
    }
  }

  private async responder(texto: string, { producto, anterior, nombre = null }: Contexto): Promise<Respuesta> {
    const indice = await this.leerIndice();
    const pregunta = interpretarPregunta(texto, indice?.marcas ?? []);
    if (pregunta.guia !== null) return responderGuia(pregunta.guia);
    switch (pregunta.tema) {
      case 'PAGO_O_PEDIDO':
        return RESPUESTA_PAGO_O_PEDIDO;
      case 'AYUDA':
        return RESPUESTA_AYUDA;
      case 'SALUDO':
        return respuestaSaludo(nombre);
      case 'RECOMENDACION':
        return RESPUESTA_RECOMENDACION;
      case 'GRACIAS':
        return RESPUESTA_GRACIAS;
      case 'GUIA':
      case 'PRODUCTOS':
        break;
    }
    if (indice === null) return RESPUESTA_SIN_CATALOGO;
    if (producto !== null) return responderSobre(producto, pregunta);
    if (!nombraAlgo(pregunta)) return this.sinProducto(pregunta, anterior, indice);

    const resultado = buscarFichas(indice.fichas, pregunta);
    const enStock = resultado.exacta && resultado.fichas.some((f) => f.origen === 'STOCK');
    if (pregunta.precio !== null && !enStock) {
      const sinLimite = buscarFichas(indice.fichas, { ...pregunta, precio: null });
      const demas = sinLimite.exacta ? sinLimite.fichas : [];
      const stock = demas.filter((f) => f.origen === 'STOCK');
      return responderBusqueda(resultado, pregunta, stock.length > 0 || resultado.fichas.length > 0 ? stock : demas);
    }
    if (pregunta.terminos.length === 0 || (enStock && !pregunta.aspectos.includes('REPOSICION'))) {
      return responderBusqueda(resultado, pregunta);
    }
    const agotadas = buscarFichas(indexar(await this.datos.noDisponibles().catch(() => [])), pregunta);
    if (agotadas.fichas.length === 0 || !agotadas.exacta) return responderBusqueda(resultado, pregunta);
    const demas = resultado.exacta ? resultado.fichas : [];
    return responderBusqueda({ fichas: [...agotadas.fichas, ...demas], exacta: true }, pregunta);
  }

  private sinProducto(pregunta: Pregunta, anterior: Ficha | null, indice: Indice): Respuesta {
    const { aspectos } = pregunta;
    if (anterior !== null && (aspectos.length > 0 || pregunta.pideGarantia)) return responderSobre(anterior, pregunta);
    const base = { tarjetas: [], acciones: [], sobre: null };
    if (aspectos.length === 1 && aspectos[0] === 'MARCA' && indice.marcas.length > 0) {
      const nombres = indice.marcas.map((m) => m.nombre).join(', ');
      return { ...base, parrafos: [`Tengo datos de estas marcas: ${nombres}. ¿De cuál quieres saber?`] };
    }
    if (pregunta.soloStock || aspectos.includes('DISPONIBILIDAD')) {
      return responderBusqueda(buscarFichas(indice.fichas, pregunta), pregunta);
    }
    if (aspectos.length > 0) return { ...base, parrafos: ['¿De qué producto? Escríbeme su nombre o su código.'] };
    return RESPUESTA_AYUDA;
  }

  private async leerIndice(): Promise<Indice | null> {
    const version = await this.datos.version();
    if (version === null) return null;
    if (this.indice?.version !== version) {
      const { fichas, marcas } = await this.datos.leer();
      this.indice = { version, fichas: indexar(fichas), marcas };
    }
    return this.indice;
  }
}

function nombraAlgo(pregunta: Pregunta): boolean {
  return (
    pregunta.terminos.length > 0 ||
    pregunta.marcas.length > 0 ||
    pregunta.precio !== null ||
    pregunta.masBaratos ||
    pregunta.codigo !== null
  );
}
