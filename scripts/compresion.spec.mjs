// Pruebas de la compresión HTTP (`npm run test:scripts`).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { agregarVary, elegirCodificacion, esComprimible } from './compresion.mjs';
import { crearServidor } from './servidor-demo-nucleo.mjs';

const GUION = 'console.log("catálogo");\n'.repeat(500);
const PRODUCTOS = JSON.stringify(Array.from({ length: 200 }, (_, id) => ({ id, nombre: 'Colonia', precio: '10.50' })));
const DESCOMPRIMIR = { br: zlib.brotliDecompressSync, gzip: zlib.gunzipSync };

const escuchar = (servidor) =>
  new Promise((listo) => servidor.listen(0, '127.0.0.1', () => listo(servidor.address().port)));
const cerrar = (servidor) =>
  new Promise((listo) => {
    servidor.close(() => listo());
    servidor.closeAllConnections?.();
  });

describe('reglas de compresión', () => {
  it('elige br, luego gzip, y respeta q=0', () => {
    expect(elegirCodificacion('gzip, deflate, br, zstd')).toBe('br');
    expect(elegirCodificacion('gzip, deflate')).toBe('gzip');
    expect(elegirCodificacion('br;q=0, gzip;q=0.5')).toBe('gzip');
    expect(elegirCodificacion('br;q=0.2, gzip;q=0.9')).toBe('gzip');
    expect(elegirCodificacion('*')).toBe('br');
    expect(elegirCodificacion('identity')).toBeNull();
    expect(elegirCodificacion('gzip;q=0')).toBeNull();
    expect(elegirCodificacion(undefined)).toBeNull();
  });

  it('comprime texto y no lo que ya viene comprimido', () => {
    for (const t of ['text/html; charset=utf-8', 'application/json', 'image/svg+xml', 'application/wasm']) {
      expect(esComprimible(t)).toBe(true);
    }
    for (const t of ['image/webp', 'image/jpeg', 'application/pdf', 'font/woff2', 'text/event-stream', undefined]) {
      expect(esComprimible(t)).toBe(false);
    }
  });

  it('agrega Vary sin perder ni repetir valores', () => {
    expect(agregarVary(undefined)).toBe('Accept-Encoding');
    expect(agregarVary('Origin')).toBe('Origin, Accept-Encoding');
    expect(agregarVary('Origin, accept-encoding')).toBe('Origin, accept-encoding');
  });
});

describe('servidor con compresión', () => {
  let raiz;
  let backend;
  let servidor;
  let puerto;

  beforeAll(async () => {
    raiz = mkdtempSync(path.join(os.tmpdir(), 'compresion-'));
    writeFileSync(path.join(raiz, 'index.html'), '<html>app</html>');
    writeFileSync(path.join(raiz, 'main-ABCD1234.js'), GUION);
    writeFileSync(path.join(raiz, 'foto.webp'), Buffer.alloc(5000, 1));
    backend = http.createServer((req, res) => {
      if (req.url === '/api/productos') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(PRODUCTOS),
          ETag: '"abc"',
          Vary: 'Origin',
        });
        res.end(PRODUCTOS);
      } else if (req.url === '/api/foto') {
        res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': 5000 });
        res.end(Buffer.alloc(5000, 1));
      } else if (req.url === '/api/nada') {
        res.writeHead(204, { 'Content-Type': 'application/json' });
        res.end();
      } else {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Content-Length': 2 });
        res.end('{}');
      }
    });
    servidor = crearServidor({ raiz, backendUrl: `http://127.0.0.1:${await escuchar(backend)}`, timeoutMs: 2000 });
    puerto = await escuchar(servidor);
  });

  afterAll(async () => {
    await cerrar(servidor);
    await cerrar(backend);
    rmSync(raiz, { recursive: true, force: true });
  });

  /** Petición sin descompresión automática, para ver los bytes reales. */
  const pedir = (ruta, aceptadas, method = 'GET') =>
    new Promise((listo, rechazar) => {
      const headers = aceptadas ? { 'Accept-Encoding': aceptadas } : {};
      http
        .request({ host: '127.0.0.1', port: puerto, path: ruta, method, headers }, (res) => {
          const trozos = [];
          res.on('data', (t) => trozos.push(t));
          res.on('end', () => listo({ estado: res.statusCode, h: res.headers, cuerpo: Buffer.concat(trozos) }));
        })
        .on('error', rechazar)
        .end();
    });

  it.each(['br', 'gzip'])('archivo del build en %s: pesa menos y llega idéntico', async (codificacion) => {
    // Dos veces: la segunda sale de la memoria.
    for (let i = 0; i < 2; i++) {
      const r = await pedir('/main-ABCD1234.js', codificacion);
      expect(r.h['content-encoding']).toBe(codificacion);
      expect(r.h.vary).toBe('Accept-Encoding');
      expect(r.h['cache-control']).toContain('immutable');
      expect(Number(r.h['content-length'])).toBe(r.cuerpo.length);
      expect(r.cuerpo.length).toBeLessThan(Buffer.byteLength(GUION) / 2);
      expect(DESCOMPRIMIR[codificacion](r.cuerpo).toString()).toBe(GUION);
    }
  });

  it('sin Accept-Encoding entrega el archivo tal cual, con Vary', async () => {
    const r = await pedir('/main-ABCD1234.js');
    expect(r.h['content-encoding']).toBeUndefined();
    expect(r.h.vary).toBe('Accept-Encoding');
    expect(r.cuerpo.toString()).toBe(GUION);
  });

  it('HEAD anuncia lo mismo que GET, sin cuerpo', async () => {
    const get = await pedir('/main-ABCD1234.js', 'br');
    const head = await pedir('/main-ABCD1234.js', 'br', 'HEAD');
    expect(head.h['content-encoding']).toBe('br');
    expect(head.h['content-length']).toBe(get.h['content-length']);
    expect(head.cuerpo.length).toBe(0);
  });

  it('no comprime fotos ni archivos pequeños', async () => {
    expect((await pedir('/foto.webp', 'br')).h['content-encoding']).toBeUndefined();
    expect((await pedir('/index.html', 'br')).h['content-encoding']).toBeUndefined();
  });

  it.each(['br', 'gzip'])('respuesta JSON de la API en %s', async (codificacion) => {
    const r = await pedir('/api/productos', codificacion);
    expect(r.h['content-encoding']).toBe(codificacion);
    expect(r.h['content-length']).toBeUndefined();
    expect(r.h.vary).toBe('Origin, Accept-Encoding');
    expect(r.h.etag).toBe('W/"abc"');
    expect(DESCOMPRIMIR[codificacion](r.cuerpo).toString()).toBe(PRODUCTOS);
  });

  it('la API pasa intacta si es foto, pequeña, sin cuerpo o no se pide compresión', async () => {
    const foto = await pedir('/api/foto', 'br');
    expect(foto.h['content-encoding']).toBeUndefined();
    expect(foto.cuerpo.length).toBe(5000);
    const pequena = await pedir('/api/otro', 'br');
    expect([pequena.estado, pequena.h['content-encoding'], pequena.cuerpo.toString()]).toEqual([401, undefined, '{}']);
    const vacia = await pedir('/api/nada', 'br');
    expect([vacia.estado, vacia.h['content-encoding']]).toEqual([204, undefined]);
    const simple = await pedir('/api/productos');
    expect([simple.h['content-encoding'], simple.h.etag]).toEqual([undefined, '"abc"']);
    expect(simple.cuerpo.toString()).toBe(PRODUCTOS);
  });
});
