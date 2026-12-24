// D-161: servidor de la app web del Cliente en producción (Railway). Sirve la app compilada con
// `npm run build:web` y reenvía `/api/` y `/politicas/` a la API por la red privada de Railway, como el panel
// (D-149). Así la app y la API comparten un solo origen HTTPS. Sin dependencias.
//
// Variables: PORT (la pone Railway; si no, PUERTO o 8080), BACKEND_URL (obligatoria, por ejemplo
// http://catalogostock-backend.railway.internal:8080), RAIZ (carpeta del build) y ESCUCHAR
// (por defecto «::», todas las interfaces, porque Railway entrega el tráfico desde su borde).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { crearServidor, direccionEscucha } from './servidor-demo-nucleo.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(process.env.RAIZ ?? path.join(aqui, '..', 'dist', 'catalogostock-web', 'browser'));
const puerto = Number(process.env.PORT ?? process.env.PUERTO ?? 8080);
const backendUrl = process.env.BACKEND_URL;

if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
  console.error('PORT no es válido.');
  process.exit(1);
}
if (!backendUrl) {
  console.error('Falta BACKEND_URL (dirección interna de la API en Railway).');
  process.exit(1);
}
let escuchar;
try {
  escuchar = direccionEscucha(process.env.ESCUCHAR ?? '::');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!existsSync(path.join(raiz, 'index.html'))) {
  console.error(`No hay build de la app web en ${raiz}. Ejecuta primero: npm run build:web`);
  process.exit(1);
}

const servidor = crearServidor({
  raiz,
  backendUrl,
  // D-204: salida rápida si la política bloqueara algo legítimo, sin volver a publicar código.
  cspSoloAviso: process.env.CSP_SOLO_AVISO === '1',
  // Solo método, ruta sin parámetros y estado (nunca cuerpos, cabeceras ni datos personales).
  registrar: (linea) => console.log(linea),
});

servidor.listen(puerto, escuchar, () => {
  console.log(`App web escuchando en el puerto ${puerto} (API → ${new URL(backendUrl).origin})`);
});

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => servidor.close(() => process.exit(0)));
}
