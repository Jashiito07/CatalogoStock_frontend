import { Routes } from '@angular/router';

import { proveerChatbot } from './chatbot.providers';
import { ChatbotPage } from './presentacion/chatbot.page';
import { ConversacionChatbot } from './presentacion/conversacion-chatbot';

/** Los proveedores viven en la ruta: el chatbot no pesa al arrancar y la conversación no se pierde al salir. */
export const rutasChatbot: Routes = [
  { path: '', providers: [proveerChatbot(), ConversacionChatbot], component: ChatbotPage },
];
