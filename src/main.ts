import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { recogerRetornoGoogle, RETORNO_GOOGLE } from './app/usuarios/infraestructura/google-misma-pestana';

// D-207: si se viene de Google, el ID token se recoge y se quita de la dirección antes de arrancar.
const retornoGoogle = recogerRetornoGoogle(window);

bootstrapApplication(App, {
  ...appConfig,
  providers: [...appConfig.providers, { provide: RETORNO_GOOGLE, useValue: retornoGoogle }],
}).catch((err) => console.error(err));
