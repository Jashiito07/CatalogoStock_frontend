import { ConfiguracionEntorno } from './configuracion-entorno';

/**
 * D-161: la app del Cliente publicada como página web en Railway, para revisarla desde el iPhone
 * y la laptop (un iPhone no instala el APK). La sirve `scripts/servidor-produccion.mjs`, que
 * reenvía `/api/` a la API por la red privada de Railway: un solo origen HTTPS, sin CORS.
 * El APK sigue usando `environment.ts` (URL absoluta de la API).
 */
export const environment: ConfiguracionEntorno = {
  produccion: true,
  apiUrl: '/api/v1',
  apiEnMismoHost: false,
  urlPanel: 'https://catalogostockadmin-production.up.railway.app',
  // D-208: por ahora es una demostración para recoger opiniones. Al abrir a clientes reales: false.
  versionDePrueba: true,
  googleClientIdWeb: '139012365246-89q8ijcd9nodhfhrh5rksk6m8o4aor0d.apps.googleusercontent.com',
};
