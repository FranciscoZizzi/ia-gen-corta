'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { crearAlmacenamientoEnMemoria } = require('../src/storage/memory');
const { sembrar, LINKS_HEREDADOS } = require('../src/seed');

// Los 8 links que la empresa ya venía usando no pueden perderse en la mudanza
// del archivo JSON a Postgres.
describe('sembrado de los links heredados', () => {
  test('el dataset heredado trae los 8 links con sus clicks', () => {
    assert.equal(LINKS_HEREDADOS.length, 8);

    const a3k = LINKS_HEREDADOS.find((l) => l.codigo === 'a3k');
    assert.equal(a3k.url, 'https://www.austral.edu.ar/ingenieria/');
    assert.equal(a3k.clicks, 42);
  });

  test('inserta todos los links con sus clicks y fechas intactos', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    const resultado = await sembrar(db);

    assert.equal(resultado.insertados, 8);
    assert.equal(await db.contar(), 8);

    const a3k = await db.buscar('a3k');
    assert.equal(a3k.clicks, 42);
    assert.equal(a3k.creado, '2026-03-02T14:11:09.000Z');
  });

  // Se corre después de cada deploy: no puede duplicar ni pisar clicks nuevos.
  test('es idempotente: correrlo dos veces no duplica ni pisa clicks', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    await sembrar(db);
    await db.registrarClick('a3k'); // el link vive: suma un click real

    const segunda = await sembrar(db);

    assert.equal(segunda.insertados, 0);
    assert.equal(segunda.omitidos, 8);
    assert.equal(await db.contar(), 8);
    assert.equal((await db.buscar('a3k')).clicks, 43, 'no debe pisar clicks reales');
  });
});
