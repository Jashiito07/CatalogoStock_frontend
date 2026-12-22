import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localeEsEc from '@angular/common/locales/es-EC';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection, Injector } from '@angular/core';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';

import { LICENCIA_PRIMENG } from '../environments/licencia-primeng';
import { routes } from './app.routes';
import { proveerCarrito } from './carrito/carrito.providers';
import { proveerCatalogos } from './catalogos/catalogos.providers';
import { proveerFidelidad } from './fidelidad/fidelidad.providers';
import { proveerPagos } from './pagos/pagos.providers';
import { proveerPedidos } from './pedidos/pedidos.providers';
import { proveerCompartido } from './compartido/compartido.providers';
import { opcionesLicencia } from './compartido/presentacion/tema/licencia-primeng';
import { CLASE_TEMA_OSCURO, ServicioTema } from './compartido/presentacion/tema/servicio-tema';
import { TemaCatalogoStock } from './compartido/presentacion/tema/tema-catalogostock';
import { proveerProductos } from './productos/productos.providers';
import { interceptorAutenticacion } from './usuarios/infraestructura/interceptor-autenticacion';
import { proveerUsuarios } from './usuarios/usuarios.providers';

registerLocaleData(localeEsEc);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Ionic Angular declara zone.js como dependencia par: se usa detección con zonas.
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideIonicAngular({ mode: 'md' }),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideRouter(routes),
    // Token de acceso y renovación con rotación ante TOKEN_VENCIDO (D-09).
    provideHttpClient(withInterceptors([interceptorAutenticacion])),
    providePrimeNG({
      // Licencia PrimeUI Community (D-59): la clave no se versiona (ver README).
      ...opcionesLicencia(LICENCIA_PRIMENG),
      theme: {
        preset: TemaCatalogoStock,
        // Modo oscuro (N2): lo activa la clase `app-oscuro` en <html> (ServicioTema).
        options: { darkModeSelector: `.${CLASE_TEMA_OSCURO}` },
      },
      ripple: true,
      translation: { noFileChosenMessage: 'Ningún archivo elegido' },
    }),
    MessageService,
    // N2: el tema se aplica antes de la primera pantalla (sin destello del tema equivocado).
    provideAppInitializer(() => inject(ServicioTema).iniciar()),
    // F4 / D-81: el catálogo se actualiza al abrir la app. Se carga aparte para no hacer más
    // pesado el arranque y no lo bloquea.
    provideAppInitializer(() => {
      const inyector = inject(Injector);
      void import('./productos/presentacion/estado-catalogo-local').then((m) =>
        inyector.get(m.EstadoCatalogoLocal).iniciar(),
      );
    }),
    { provide: LOCALE_ID, useValue: 'es-EC' },
    proveerCompartido(),
    proveerUsuarios(),
    proveerProductos(),
    proveerCatalogos(),
    proveerCarrito(),
    proveerPedidos(),
    proveerPagos(),
    proveerFidelidad(),
  ],
};
