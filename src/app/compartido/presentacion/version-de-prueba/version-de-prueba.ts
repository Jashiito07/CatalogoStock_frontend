import { InjectionToken } from '@angular/core';

import { environment } from '../../../../environments/environment';

/**
 * D-208: `true` mientras la app web publicada es una demostración para recoger opiniones.
 * Se apaga en `environment.web.ts` al abrir a clientes reales.
 */
export const VERSION_DE_PRUEBA = new InjectionToken<boolean>('VERSION_DE_PRUEBA', {
  providedIn: 'root',
  factory: () => environment.versionDePrueba ?? false,
});
