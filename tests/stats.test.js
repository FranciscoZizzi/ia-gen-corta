'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { levantarApp } = require('./helper');
const { crearAlmacenamientoEnMemoria } = require('../src/storage/memory');

// SPEC §4.3 — GET /api/links/:codigo/stats
describe('GET /api/links/:codigo/stats', () => {
  let app;

  before(async () => {
    // Un link histórico de 3 caracteres, como los que ya existían.
    const almacenamiento = crearAlmacenamientoEnMemoria([
      {
        codigo: 'a3k',
        url: 'https://www.austral.edu.ar/ingenieria/',
        clicks: 42,
        creado: '2026-03-02T14:11:09.000Z',
      },
    ]);
    app = await levantarApp({ almacenamiento });
  });
  after(async () => { await app.cerrar(); });

  test('devuelve clicks, url original y fecha de creacion', async () => {
    const { res, body } = await app.stats('a3k');

    assert.equal(res.status, 200);
    assert.deepEqual(body, {
      codigo: 'a3k',
      url: 'https://www.austral.edu.ar/ingenieria/',
      clicks: 42,
      creado: '2026-03-02T14:11:09.000Z',
    });
  });

  test('un codigo inexistente devuelve 404', async () => {
    const { res, body } = await app.stats('nadaaaa');
    assert.equal(res.status, 404);
    assert.equal(body.error, 'No existe ese link');
  });

  // SPEC §3 — los códigos históricos de 3 caracteres siguen funcionando
  test('un codigo historico de 3 caracteres sigue redirigiendo', async () => {
    const res = await app.visitar('a3k');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://www.austral.edu.ar/ingenieria/');
  });

  test('creado es un ISO-8601 valido en los links nuevos', async () => {
    const { body } = await app.crear('https://fechado.com');
    const { body: stats } = await app.stats(body.codigo);

    assert.equal(new Date(stats.creado).toISOString(), stats.creado);
  });
});

// SPEC §4.4 — health check
describe('GET /api/health', () => {
  let app;
  before(async () => { app = await levantarApp(); });
  after(async () => { await app.cerrar(); });

  test('reporta que el servicio esta vivo y que backend usa', async () => {
    const res = await fetch(`${app.base}/api/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.storage, 'memory');
  });
});
