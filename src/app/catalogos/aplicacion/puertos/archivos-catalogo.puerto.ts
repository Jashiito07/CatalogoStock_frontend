/**
 * Avance de una descarga: fracción entre 0 y 1, o `null` si el servidor no informó el
 * tamaño total (barra indeterminada).
 */
export type OyenteProgreso = (fraccion: number | null) => void;

/**
 * Archivos PDF de los catálogos (D-65, DEC-24). En Android se guardan en el almacenamiento
 * privado de la app y se abren con el visor del teléfono; en el navegador no se guardan.
 */
export interface ArchivosCatalogo {
  /** `true` en el teléfono; `false` en el navegador (el PDF se abre sin guardarlo). */
  readonly guardaEnDispositivo: boolean;
  /**
   * Descarga el PDF con la sesión del Cliente y devuelve su ruta local.
   * @param urlArchivo ruta del contrato (`/api/v1/catalogos/<id>/archivo`) o URL absoluta.
   */
  descargar(id: string, urlArchivo: string, alProgresar: OyenteProgreso): Promise<string>;
  /** Abre un PDF ya descargado con el visor del teléfono. */
  abrir(rutaLocal: string): Promise<void>;
  /** Navegador: descarga el PDF en memoria y lo abre en una pestaña nueva, sin guardarlo. */
  abrirEnLinea(urlArchivo: string, alProgresar: OyenteProgreso): Promise<void>;
  /** Borra el PDF del teléfono. No falla si ya no existe. */
  borrar(rutaLocal: string): Promise<void>;
}
