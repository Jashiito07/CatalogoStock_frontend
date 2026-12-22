/**
 * Dinero exacto en centavos de dólar (USD).
 *
 * Nunca se suman números de punto flotante: todos los cálculos se hacen con
 * enteros de centavos. Los montos llegan de la API y de SQLite como texto
 * decimal («12.50») y se devuelven en el mismo formato.
 *
 * Capa de dominio: sin dependencias de frameworks.
 */
const PATRON_TEXTO_DECIMAL = /^(\d+)(?:\.(\d{1,2}))?$/;

const FORMATO_MONEDA = new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export class ErrorDinero extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDinero';
  }
}

export class Dinero {
  private constructor(readonly centavos: number) {}

  static cero(): Dinero {
    return new Dinero(0);
  }

  static desdeCentavos(centavos: number): Dinero {
    if (!Number.isSafeInteger(centavos) || centavos < 0) {
      throw new ErrorDinero(`Cantidad de centavos inválida: ${centavos}`);
    }
    return new Dinero(centavos);
  }

  /** Convierte un texto decimal como «12.50», «12.5» o «12» en dinero exacto. */
  static desdeTexto(texto: string): Dinero {
    const coincidencia = PATRON_TEXTO_DECIMAL.exec(texto.trim());
    if (!coincidencia) {
      throw new ErrorDinero(`Monto inválido: «${texto}»`);
    }
    const [, enteros, decimales = ''] = coincidencia;
    const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
    return Dinero.desdeCentavos(centavos);
  }

  sumar(otro: Dinero): Dinero {
    return Dinero.desdeCentavos(this.centavos + otro.centavos);
  }

  /** Multiplica por una cantidad entera no negativa (por ejemplo, unidades de un producto). */
  multiplicar(cantidad: number): Dinero {
    if (!Number.isSafeInteger(cantidad) || cantidad < 0) {
      throw new ErrorDinero(`La cantidad debe ser un entero no negativo: ${cantidad}`);
    }
    return Dinero.desdeCentavos(this.centavos * cantidad);
  }

  /** Resta sin bajar de cero (un descuento nunca deja un monto negativo). */
  restarHastaCero(otro: Dinero): Dinero {
    return Dinero.desdeCentavos(Math.max(0, this.centavos - otro.centavos));
  }

  /**
   * Porcentaje entero (0 a 100), redondeado al centavo con la mitad hacia arriba (FID, D-100), igual
   * que el servidor. Solo con enteros: sin punto flotante.
   */
  porcentaje(porcentaje: number): Dinero {
    if (!Number.isSafeInteger(porcentaje) || porcentaje < 0 || porcentaje > 100) {
      throw new ErrorDinero(`Porcentaje inválido: ${porcentaje}`);
    }
    return Dinero.desdeCentavos(Math.floor((this.centavos * porcentaje + 50) / 100));
  }

  /**
   * D-182: el descuento desde el precio normal, como lo imprime la revista. La marca aplica un múltiplo
   * de 5 % y baja el precio a los 50 centavos: 58.00 → 46.00 es «20 %», no 21 %. Si ningún múltiplo da
   * ese precio, el entero más cercano. `null` si no hay descuento.
   */
  porcentajeDeDescuento(precio: Dinero): number | null {
    const normal = this.centavos;
    if (precio.centavos >= normal) return null;
    const exacto = ((normal - precio.centavos) * 100) / normal;
    const impresos = Array.from({ length: 19 }, (_, i) => (i + 1) * 5).filter(
      (m) => Math.floor((normal * (100 - m)) / 5000) * 50 === precio.centavos,
    );
    const [cercano] = impresos.sort((a, b) => Math.abs(a - exacto) - Math.abs(b - exacto));
    return (cercano ?? Math.round(exacto)) || null;
  }

  igualA(otro: Dinero): boolean {
    return this.centavos === otro.centavos;
  }

  esCero(): boolean {
    return this.centavos === 0;
  }

  /** Texto decimal con dos decimales («12.50»), para la API y SQLite. */
  aTexto(): string {
    const enteros = Math.trunc(this.centavos / 100);
    const decimales = (this.centavos % 100).toString().padStart(2, '0');
    return `${enteros}.${decimales}`;
  }

  /** Formato de Ecuador para mostrar en pantalla («$1.234,56»). */
  formatear(): string {
    // La división solo se usa para presentar; Intl redondea a dos decimales y el
    // valor n/100 representa exactamente cualquier monto de dos decimales al redondear.
    return FORMATO_MONEDA.format(this.centavos / 100);
  }

  /** Suma una lista de montos de forma exacta. */
  static total(montos: readonly Dinero[]): Dinero {
    return montos.reduce((acumulado, monto) => acumulado.sumar(monto), Dinero.cero());
  }
}
