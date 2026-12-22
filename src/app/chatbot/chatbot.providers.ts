import { inject, InjectionToken, Provider } from '@angular/core';

import { GestionCarrito } from '../carrito/aplicacion/gestion-carrito';
import { IndiceEncargo } from '../catalogos/aplicacion/casos-uso/indice-encargo.caso-uso';
import { CONECTIVIDAD } from '../compartido/compartido.providers';
import { SincronizarCatalogo } from '../productos/aplicacion/casos-uso/sincronizar-catalogo.caso-uso';
import { CATALOGO_LOCAL } from '../productos/productos.providers';
import { GestorSesion } from '../usuarios/aplicacion/gestor-sesion';
import { DatosChatbot } from './aplicacion/puertos/datos-chatbot.puerto';
import { ResponderPregunta } from './aplicacion/responder-pregunta.caso-uso';
import { DatosChatbotLocal } from './infraestructura/datos-chatbot.local';

export const DATOS_CHATBOT = new InjectionToken<DatosChatbot>('DATOS_CHATBOT');

/** Puertos y casos de uso del chatbot (F10, D-179). Se proveen en su ruta: no pesan al arrancar. */
export function proveerChatbot(): Provider[] {
  return [
    {
      provide: DATOS_CHATBOT,
      useFactory: () => {
        const gestor = inject(GestorSesion);
        return new DatosChatbotLocal(
          inject(CATALOGO_LOCAL),
          inject(SincronizarCatalogo),
          inject(IndiceEncargo),
          inject(GestionCarrito),
          inject(CONECTIVIDAD),
          () => gestor.actual()?.usuario.id ?? null,
        );
      },
    },
    { provide: ResponderPregunta, useFactory: () => new ResponderPregunta(inject(DATOS_CHATBOT)) },
  ];
}
