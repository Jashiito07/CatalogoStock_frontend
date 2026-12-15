/** D-140: enviar la imagen de una página de la revista con un texto (WhatsApp u otra app). */
export interface CompartirPagina {
  /**
   * Abre el menú de compartir del celular con la imagen (`urlImagen`: la que se ve en la revista) y el
   * texto. Devuelve `false` si el Cliente lo canceló o el equipo no puede compartir archivos (en ese
   * caso se abre WhatsApp solo con el texto).
   */
  compartir(urlImagen: string, texto: string, nombreArchivo: string): Promise<boolean>;
}
