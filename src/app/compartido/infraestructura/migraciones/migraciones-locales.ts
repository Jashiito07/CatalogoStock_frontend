/**
 * Migraciones locales de SQLite, numeradas y aplicadas en orden al arrancar.
 *
 * Reglas:
 * - Nunca modifiques una migración ya publicada: agrega una nueva (002-…, 003-…).
 * - Nunca borres datos del usuario (carrito, guardados, cola de cambios) en una migración.
 * - El dinero se guarda como texto decimal y se calcula con `Dinero`.
 */
export interface MigracionLocal {
  readonly version: number;
  readonly nombre: string;
  readonly sentencias: readonly string[];
}

export const MIGRACIONES_LOCALES: readonly MigracionLocal[] = [
  {
    version: 1,
    nombre: '001-inicial',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS metadatos (
        clave TEXT PRIMARY KEY NOT NULL,
        valor TEXT NOT NULL
      )`,
    ],
  },
  {
    // P-033 / D-65: ficha de los catálogos PDF descargados, para listarlos y abrirlos sin
    // conexión. El PDF vive en el almacenamiento privado de la app (`ruta_local`), no aquí.
    version: 2,
    nombre: '002-catalogos-descargados',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS catalogos_descargados (
        id TEXT PRIMARY KEY NOT NULL,
        nombre TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        marca_color TEXT NOT NULL,
        marca_texto_sobre_color TEXT NOT NULL,
        tamanio_bytes INTEGER NOT NULL CHECK (tamanio_bytes > 0),
        creado_en TEXT NOT NULL,
        ruta_local TEXT NOT NULL,
        descargado_en TEXT NOT NULL
      )`,
    ],
  },
  {
    // F4 / D-79 a D-81: catálogo descargado para verlo sin conexión (RF-SIN-01, CA-10). Se
    // reemplaza completo en cada actualización. Las fotos viven en el almacenamiento privado
    // de la app; `fotos_locales` solo recuerda cuáles ya están guardadas.
    version: 3,
    nombre: '003-catalogo-local',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS marcas_locales (
        id TEXT PRIMARY KEY NOT NULL,
        nombre TEXT NOT NULL,
        color TEXT NOT NULL,
        color_acento TEXT,
        texto_sobre_color TEXT NOT NULL,
        texto_sobre_acento TEXT,
        orden INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS productos_locales (
        id TEXT PRIMARY KEY NOT NULL,
        posicion INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        busqueda TEXT NOT NULL,
        marca_id TEXT NOT NULL,
        precio TEXT NOT NULL,
        descripcion TEXT NOT NULL,
        disponibilidad TEXT NOT NULL,
        imagenes TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS ix_productos_locales_marca ON productos_locales (marca_id, posicion)`,
      `CREATE TABLE IF NOT EXISTS fotos_locales (
        url_remota TEXT PRIMARY KEY NOT NULL,
        ruta_local TEXT NOT NULL,
        guardada_en TEXT NOT NULL
      )`,
    ],
  },
  {
    // F5 / D-86 a D-89: carrito y guardados de cada cuenta (RF-CAR-01 a RF-CAR-06, RNF-08).
    // Guardan una copia del nombre y la marca para mostrarlos aunque el producto ya no esté
    // en el catálogo (D-88). El precio es texto decimal (sin flotantes).
    version: 4,
    nombre: '004-carrito',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS carrito_items (
        usuario_id TEXT NOT NULL,
        producto_id TEXT NOT NULL,
        cantidad INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 99),
        precio_al_agregar TEXT NOT NULL,
        nombre TEXT NOT NULL,
        marca_id TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        agregado_en TEXT NOT NULL,
        actualizado_en TEXT NOT NULL,
        PRIMARY KEY (usuario_id, producto_id)
      )`,
      `CREATE TABLE IF NOT EXISTS guardados (
        usuario_id TEXT NOT NULL,
        producto_id TEXT NOT NULL,
        precio_al_guardar TEXT NOT NULL,
        nombre TEXT NOT NULL,
        marca_id TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        guardado_en TEXT NOT NULL,
        PRIMARY KEY (usuario_id, producto_id)
      )`,
    ],
  },
  {
    // D-90: «Agregar por código». El código del catálogo de la marca y su forma normalizada
    // (sin espacios, en mayúsculas) para buscar sin conexión. Se llenan en la siguiente
    // actualización del catálogo (D-81).
    version: 5,
    nombre: '005-codigo-producto',
    sentencias: [
      `ALTER TABLE productos_locales ADD COLUMN codigo TEXT`,
      `ALTER TABLE productos_locales ADD COLUMN codigo_busqueda TEXT`,
      `CREATE INDEX IF NOT EXISTS ix_productos_locales_codigo ON productos_locales (marca_id, codigo_busqueda)`,
    ],
  },
  {
    // F5b / D-91 a D-95, D-103, D-109, D-111: índice de códigos del PDF de cada marca para el
    // pedido por encargo (se reemplaza entero en cada descarga) y los encargos del carrito de cada
    // cuenta (RNF-08). Un encargo es un código o, en un SET de combinación, dos códigos («A+B»).
    version: 6,
    nombre: '006-por-encargo',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS codigos_encargo (
        catalogo_id TEXT NOT NULL,
        catalogo_nombre TEXT NOT NULL,
        marca_id TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        codigo TEXT NOT NULL,
        nombre TEXT NOT NULL,
        precio TEXT NOT NULL,
        precio_normal TEXT,
        pagina INTEGER NOT NULL,
        dos_por_uno INTEGER NOT NULL DEFAULT 0,
        grupo_combinacion TEXT,
        parte_combinacion INTEGER,
        PRIMARY KEY (catalogo_id, codigo)
      )`,
      `CREATE INDEX IF NOT EXISTS ix_codigos_encargo_marca ON codigos_encargo (marca_id, codigo)`,
      `CREATE TABLE IF NOT EXISTS carrito_encargos (
        usuario_id TEXT NOT NULL,
        clave TEXT NOT NULL,
        catalogo_id TEXT NOT NULL,
        marca_id TEXT NOT NULL,
        marca_nombre TEXT NOT NULL,
        codigos TEXT NOT NULL,
        nombre TEXT NOT NULL,
        precio_al_agregar TEXT NOT NULL,
        precio_normal TEXT,
        dos_por_uno INTEGER NOT NULL DEFAULT 0,
        cantidad INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 99),
        agregado_en TEXT NOT NULL,
        actualizado_en TEXT NOT NULL,
        PRIMARY KEY (usuario_id, clave)
      )`,
    ],
  },
  {
    // F6 / RF-SIN-02, RF-SIN-04, RN-06, RNF-07, RNF-08: pedidos de cada cuenta. Un pedido creado aquí
    // guarda la solicitud con su UUID (`id_cambio`) hasta que el servidor lo recibe: es la cola de
    // envío y sobrevive al cierre de la app. `datos` es la última copia (oficial si ya se envió).
    version: 7,
    nombre: '007-pedidos',
    sentencias: [
      `CREATE TABLE IF NOT EXISTS pedidos_locales (
        usuario_id TEXT NOT NULL,
        clave TEXT NOT NULL,
        id_servidor TEXT,
        envio TEXT NOT NULL CHECK (envio IN ('PENDIENTE', 'ENVIADO', 'RECHAZADO')),
        error_envio TEXT,
        solicitud TEXT,
        datos TEXT NOT NULL,
        creado_en TEXT NOT NULL,
        actualizado_en TEXT NOT NULL,
        PRIMARY KEY (usuario_id, clave)
      )`,
      `CREATE INDEX IF NOT EXISTS ix_pedidos_locales_envio ON pedidos_locales (usuario_id, envio, creado_en)`,
      `CREATE INDEX IF NOT EXISTS ix_pedidos_locales_servidor ON pedidos_locales (usuario_id, id_servidor)`,
    ],
  },
  {
    // D-119 (revista, parte D): dónde está impreso cada código en su página, en % de la página,
    // para poner ahí el botón «Pedir». Solo agrega columnas; se llenan en la siguiente descarga del
    // índice (se reemplaza entero).
    version: 8,
    nombre: '008-zona-codigo',
    sentencias: [
      `ALTER TABLE codigos_encargo ADD COLUMN zona_x REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN zona_y REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN zona_ancho REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN zona_alto REAL`,
      `CREATE INDEX IF NOT EXISTS ix_codigos_encargo_pagina ON codigos_encargo (catalogo_id, pagina)`,
    ],
  },
  {
    // D-119 (revista, parte E): cuántas páginas de la revista se guardaron en el celular para verla
    // sin conexión. NULL = solo el PDF (como antes); en ese caso `ruta_local` es el PDF y, si no, la
    // carpeta de las páginas.
    version: 9,
    nombre: '009-revista-guardada',
    sentencias: [`ALTER TABLE catalogos_descargados ADD COLUMN paginas INTEGER`],
  },
  {
    // REV2 (D-130, D-131): color del tono (#rrggbb) para la cuadrícula de la ficha y recuadro de la
    // foto del producto en la página (en %). NULL si el servidor no los obtuvo.
    version: 10,
    nombre: '010-aspecto-revista',
    sentencias: [
      `ALTER TABLE codigos_encargo ADD COLUMN color TEXT`,
      `ALTER TABLE codigos_encargo ADD COLUMN recorte_x REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN recorte_y REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN recorte_ancho REAL`,
      `ALTER TABLE codigos_encargo ADD COLUMN recorte_alto REAL`,
    ],
  },
  {
    // D-138: otras páginas donde aparece cada código (JSON `[{ pagina, zona, recorte }]`); NULL si
    // solo está en su página. Hay que volver a descargar el índice para llenarla.
    version: 11,
    nombre: '011-ubicaciones-codigos',
    sentencias: [`ALTER TABLE codigos_encargo ADD COLUMN ubicaciones TEXT`],
  },
  {
    // D-153: descripción breve del producto (tipo, contenido y notas del catálogo); NULL si no hay.
    // Hay que volver a descargar el índice para llenarla.
    version: 12,
    nombre: '012-descripcion-codigos',
    sentencias: [`ALTER TABLE codigos_encargo ADD COLUMN descripcion TEXT`],
  },
  {
    // D-167: el Vendedor movió el botón «Pedir» a mano (1) y no se acomoda solo; 0 si no. Se llena
    // al volver a descargar el índice.
    version: 13,
    nombre: '013-boton-fijo-codigos',
    sentencias: [`ALTER TABLE codigos_encargo ADD COLUMN boton_fijo INTEGER NOT NULL DEFAULT 0`],
  },
  {
    // D-172: la foto del tono (uña, labio, base) en su página, JSON `{ x, y, ancho, alto }` en %; NULL
    // si no hay. Se llena al volver a descargar el índice.
    version: 14,
    nombre: '014-muestra-codigos',
    sentencias: [`ALTER TABLE codigos_encargo ADD COLUMN muestra TEXT`],
  },
  {
    // D-187: ruta de la foto que subió el Vendedor para el cuadro de «Pedir»; NULL = recorte de la
    // página. Se llena al volver a descargar el índice.
    version: 15,
    nombre: '015-foto-codigos',
    sentencias: [`ALTER TABLE codigos_encargo ADD COLUMN foto TEXT`],
  },
];
