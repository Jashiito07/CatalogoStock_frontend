/**
 * D-177: la revista abierta a dos páginas. Un «pliego» es lo que se ve a la vez: el 0 es la portada
 * sola (a la derecha) y el `p` muestra las páginas `2p` y `2p + 1`. Una «hoja» de papel tiene por
 * delante la página `2h + 1` y por detrás la `2h + 2`; al pasar la hoja `h` se va del pliego `h` al `h + 1`.
 */
export const pliegoDe = (pagina: number): number => Math.floor(pagina / 2);

export const ultimoPliego = (total: number): number => Math.floor(total / 2);

/** Las páginas que se ven en un pliego, de izquierda a derecha. */
export const paginasDelPliego = (pliego: number, total: number): number[] =>
  [pliego * 2, pliego * 2 + 1].filter((n) => n >= 1 && n <= total);

/** Las hojas del pliego y las de al lado, para que pasar la hoja no espere. */
export function hojasCercanas(pliego: number, total: number): number[] {
  return [pliego - 2, pliego - 1, pliego, pliego + 1].filter((h) => h >= 0 && h < Math.ceil(total / 2));
}

/** Lo que dice el contador: «1», «2 – 3»… */
export const textoPliego = (pagina: number, total: number): string =>
  paginasDelPliego(pliegoDe(pagina), total).join(' – ');
