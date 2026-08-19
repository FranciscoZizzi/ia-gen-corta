'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { levantarApp } = require('./helper');

// SPEC §4.2 — GET /:codigo
describe('GET /:codigo', () => {
  let app;
  before(async () => { app = await levantarApp(); });
  after(async () => { await app.cerrar(); });

  test('redirige con 302 y Location a la url original', async () => {
    const { body } = await app.crear('https://destino.com/pagina');
    const res = await app.visitar(body.codigo);

    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://destino.com/pagina');
  });

  // SPEC §4.2 — un 301 queda cacheado y congela el contador
  test('NO usa 301: un redirect permanente cacheado dejaria de contar clicks', async () => {
    const { body } = await app.crear('https://destino.com');
    const res = await app.visitar(body.codigo);
    assert.notEqual(res.status, 301);
  });

  test('un codigo inexistente devuelve 404', async () => {
    const res = await app.visitar('nopeeee');
    assert.equal(res.status, 404);
  });

  test('conserva el query string y el fragmento de la url original', async () => {
    const url = 'https://destino.com/buscar?q=corta&pagina=2';
    const { body } = await app.crear(url);
    const res = await app.visitar(body.codigo);
    assert.equal(res.headers.get('location'), url);
  });
});

// SPEC §5 — "las estadísticas dicen la verdad"
describe('conteo de clicks', () => {
  let app;
  before(async () => { app = await levantarApp(); });
  after(async () => { await app.cerrar(); });

  test('cada redireccion suma exactamente un click', async () => {
    const { body } = await app.crear('https://contador.com');

    for (let i = 0; i < 5; i++) await app.visitar(body.codigo);

    const { body: stats } = await app.stats(body.codigo);
    assert.equal(stats.clicks, 5);
  });

  // SPEC §5.1 — durabilidad: el incremento se persiste, no vive en una copia
  test('el incremento se persiste en el almacenamiento, no en memoria descartable', async () => {
    const { body } = await app.crear('https://durable.com');
    await app.visitar(body.codigo);

    const guardado = await app.almacenamiento.buscar(body.codigo);
    assert.equal(guardado.clicks, 1);
  });

  // SPEC §5.2 — atomicidad
  test('20 visitas concurrentes suman 20, no menos', async () => {
    const { body } = await app.crear('https://concurrente.com');

    await Promise.all(
      Array.from({ length: 20 }, () => app.visitar(body.codigo))
    );

    const { body: stats } = await app.stats(body.codigo);
    assert.equal(stats.clicks, 20);
  });

  // SPEC §5.3 — nada más cuenta
  test('un 404 no incrementa ningun contador', async () => {
    const { body } = await app.crear('https://intacto.com');
    await app.visitar('inexis');

    const { body: stats } = await app.stats(body.codigo);
    assert.equal(stats.clicks, 0);
  });

  test('consultar las estadisticas no incrementa clicks', async () => {
    const { body } = await app.crear('https://solo-lectura.com');

    await app.stats(body.codigo);
    await app.stats(body.codigo);

    const { body: stats } = await app.stats(body.codigo);
    assert.equal(stats.clicks, 0);
  });

  test('un POST invalido no incrementa clicks de nadie', async () => {
    const { body } = await app.crear('https://ajeno.com');
    await app.crear('javascript:alert(1)');

    const { body: stats } = await app.stats(body.codigo);
    assert.equal(stats.clicks, 0);
  });
});
