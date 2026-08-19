'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { levantarApp } = require('./helper');

// SPEC §4.1 — POST /api/links
describe('POST /api/links', () => {
  let app;
  before(async () => { app = await levantarApp(); });
  after(async () => { await app.cerrar(); });

  test('devuelve 201 con codigo, ruta corta y url', async () => {
    const { res, body } = await app.crear('https://ejemplo.com/una/ruta/larga');

    assert.equal(res.status, 201);
    assert.equal(typeof body.codigo, 'string');
    assert.equal(body.corta, `/${body.codigo}`);
    assert.equal(body.url, 'https://ejemplo.com/una/ruta/larga');
  });

  // SPEC §3 — códigos de 7 caracteres del alfabeto [a-z0-9]
  test('el codigo generado tiene 7 caracteres del alfabeto', async () => {
    const { body } = await app.crear('https://ejemplo.com');
    assert.match(body.codigo, /^[a-z0-9]{7}$/);
  });

  // SPEC §4.1 — Corta no deduplica: cada quien tiene sus propias estadísticas
  test('la misma url dos veces da dos codigos distintos', async () => {
    const a = await app.crear('https://misma.com');
    const b = await app.crear('https://misma.com');
    assert.notEqual(a.body.codigo, b.body.codigo);
  });

  test('acepta http ademas de https', async () => {
    const { res } = await app.crear('http://interno.oficina/planilla');
    assert.equal(res.status, 201);
  });
});

// SPEC §4.1 — tabla de casos borde
describe('POST /api/links: entradas invalidas', () => {
  let app;
  before(async () => { app = await levantarApp(); });
  after(async () => { await app.cerrar(); });

  const rechazos = [
    ['sin url',            undefined,                    'Falta la url'],
    ['url vacia',          '',                           'Falta la url'],
    ['url con espacios',   '   ',                        'Falta la url'],
    ['url no absoluta',    'no-soy-una-url',             'URL inválida'],
    ['ruta relativa',      '/algo/local',                'URL inválida'],
    ['esquema javascript', 'javascript:alert(1)',        'Solo se aceptan URLs http o https'],
    ['esquema data',       'data:text/html,<h1>hola</h1>','Solo se aceptan URLs http o https'],
    ['esquema file',       'file:///etc/passwd',         'Solo se aceptan URLs http o https'],
  ];

  for (const [nombre, url, error] of rechazos) {
    test(`rechaza ${nombre} con 400`, async () => {
      const { res, body } = await app.crear(url);
      assert.equal(res.status, 400);
      assert.equal(body.error, error);
    });
  }

  test('rechaza una url de mas de 2048 caracteres', async () => {
    const larga = 'https://ejemplo.com/' + 'a'.repeat(2100);
    const { res, body } = await app.crear(larga);
    assert.equal(res.status, 400);
    assert.equal(body.error, 'URL demasiado larga');
  });

  test('rechaza un body que no es JSON valido', async () => {
    const { res, body } = await app.crear(null, { cuerpoCrudo: '{ esto no es json' });
    assert.equal(res.status, 400);
    assert.equal(body.error, 'JSON inválido');
  });

  test('una entrada invalida no guarda nada', async () => {
    await app.crear('javascript:alert(1)');
    assert.equal(await app.almacenamiento.contar(), 0);
  });
});
