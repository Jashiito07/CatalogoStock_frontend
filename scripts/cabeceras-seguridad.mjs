// Cabeceras de seguridad del servidor web (D-204). Sin dependencias.
//
// - CSP: el navegador solo ejecuta el código que entrega este servidor. Si entrara código ajeno,
//   no se ejecutaría ni podría enviar la sesión a otro sitio.
// - HSTS: el navegador recuerda durante un año que aquí solo se entra por HTTPS. Los navegadores
//   la ignoran en `http://`, así que no afecta a las pruebas por Wi-Fi.

const POLITICA = {
  'default-src': ["'self'"],
  // `wasm-unsafe-eval`: solo permite WebAssembly (la base local SQLite en el navegador), no `eval`.
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  // PrimeNG y Angular escriben sus estilos en la página; no hay código ejecutable en ellos.
  'style-src': ["'self'", "'unsafe-inline'"],
  // `blob:`: fotos que se descargan con la sesión. `data:`: íconos pequeños dentro del CSS.
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
};

/** Texto de la cabecera CSP. */
export function textoCsp() {
  return Object.entries(POLITICA)
    .map(([directiva, valores]) => `${directiva} ${valores.join(' ')}`)
    .join('; ');
}

/**
 * Cabeceras para todas las respuestas. Con `soloAviso` la CSP no bloquea: el navegador solo
 * anota en su consola lo que habría bloqueado (variable `CSP_SOLO_AVISO=1`).
 * @param {{ soloAviso?: boolean }} [opciones]
 * @returns {Record<string, string>}
 */
export function cabecerasSeguridad({ soloAviso = false } = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=31536000',
    [soloAviso ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy']: textoCsp(),
  };
}
