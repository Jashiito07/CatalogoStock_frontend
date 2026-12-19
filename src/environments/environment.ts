import { ConfiguracionEntorno } from './configuracion-entorno';

/**
 * Configuración de producción. Solo la URL base de la API: nunca credenciales
 * (las de PayPhone viven en el backend, RN-16).
 *
 * Producción en Railway (D-149, HTTPS por RNF-01). La app se niega a
 * arrancar en producción con una URL que no sea HTTPS (`resolverUrlApi`).
 */
export const environment: ConfiguracionEntorno = {
  produccion: true,
  apiUrl: 'https://catalogostock-backend-production.up.railway.app/api/v1',
  apiEnMismoHost: false,
  urlPanel: 'https://catalogostockadmin-production.up.railway.app',
  googleClientIdWeb: '139012365246-89q8ijcd9nodhfhrh5rksk6m8o4aor0d.apps.googleusercontent.com',
};
