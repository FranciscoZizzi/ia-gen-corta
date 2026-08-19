'use strict';

const path = require('node:path');
const express = require('express');

const { generarCodigo: generarCodigoPorDefecto } = require('./codes');
const { validarUrl } = require('./urls');
const { CodigoDuplicadoError } = require('./storage/errores');

/** Intentos de generación ante una colisión antes de rendirse. SPEC.md §7. */
const REINTENTOS = 5;

const PUBLIC = path.join(__dirname, '..', 'public');

/**
 * Construye la app de Express. No llama a listen(): así los tests la levantan
 * en un puerto efímero y el entrypoint decide el puerto real.
 *
 * @param {object} deps
 * @param {object} deps.almacenamiento backend que cumple el contrato de SPEC.md §6
 * @param {function} [deps.generarCodigo] inyectable para forzar colisiones en tests
 */
function createApp({ almacenamiento, generarCodigo = generarCodigoPorDefecto }) {
  const app = express();

  app.use(express.json({ limit: '10kb' }));
  app.use(manejarJsonInvalido);

  // Los estáticos van primero: si no, `/:codigo` se comería `estilos.css`.
  app.use(express.static(PUBLIC));

  // SPEC §4.4
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: almacenamiento.nombre });
  });

  // SPEC §4.1 — crear un link corto
  app.post('/api/links', async (req, res, next) => {
    const validacion = validarUrl(req.body?.url);
    if (!validacion.ok) {
      return res.status(400).json({ error: validacion.error });
    }

    const creado = new Date().toISOString();

    // Ante una colisión no pisamos ni devolvemos el link ajeno: generamos otro
    // código y reintentamos. El usuario nunca se entera. SPEC.md §7.
    for (let intento = 0; intento < REINTENTOS; intento++) {
      const codigo = generarCodigo();
      try {
        const link = await almacenamiento.crear({ codigo, url: validacion.url, creado });
        return res.status(201).json({
          codigo: link.codigo,
          corta: `/${link.codigo}`,
          url: link.url,
        });
      } catch (error) {
        if (error instanceof CodigoDuplicadoError) continue;
        return next(error);
      }
    }

    // Estadísticamente absurdo con 7 caracteres, pero preferimos un error
    // honesto antes que emitir un código duplicado.
    next(new Error(`No se pudo generar un código libre en ${REINTENTOS} intentos`));
  });

  // SPEC §4.3 — estadísticas. Consultar NO incrementa clicks.
  app.get('/api/links/:codigo/stats', async (req, res, next) => {
    try {
      const link = await almacenamiento.buscar(req.params.codigo);
      if (!link) return res.status(404).json({ error: 'No existe ese link' });

      res.json({
        codigo: link.codigo,
        url: link.url,
        clicks: link.clicks,
        creado: link.creado,
      });
    } catch (error) {
      next(error);
    }
  });

  // SPEC §4.2 — redirigir. Última ruta: es la más genérica.
  app.get('/:codigo', async (req, res, next) => {
    try {
      // Cuenta y persiste ANTES de redirigir. Si esto falla, el catch responde
      // 500 y no redirigimos: mejor un error visible que un click perdido.
      const link = await almacenamiento.registrarClick(req.params.codigo);
      if (!link) return responder404(res);

      // 302 y no 301: un redirect permanente queda cacheado por el navegador,
      // la segunda visita no llega al servidor y el contador se congela.
      res.redirect(302, link.url);
    } catch (error) {
      next(error);
    }
  });

  app.use((_req, res) => responder404(res));
  app.use(manejarErrores);

  return app;
}

function manejarJsonInvalido(error, _req, res, next) {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  next(error);
}

function manejarErrores(error, _req, res, _next) {
  console.error('[corta]', error);
  res.status(500).json({ error: 'Error interno' });
}

function responder404(res) {
  res.status(404).type('html').send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Corta: link no encontrado</title>
  <link rel="stylesheet" href="/estilos.css">
</head>
<body>
  <main class="tarjeta">
    <h1>404</h1>
    <p class="sub">Ese link corto no existe, o nunca existió.</p>
    <p class="pie"><a href="/">Acortar una URL</a></p>
  </main>
</body>
</html>`);
}

module.exports = { createApp };
