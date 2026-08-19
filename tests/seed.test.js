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

// El sembrado en producción no puede correrse a mano: la plataforma no da
// shell y DATABASE_URL no es legible desde afuera. Se hace al arrancar.
describe('sembrado automatico al arrancar', () => {
  const { sembrarSiCorresponde } = require('../src/seed');

  test('no siembra si SEED_ON_BOOT no esta activado', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    const resultado = await sembrarSiCorresponde(db, {});

    assert.equal(resultado, null);
    assert.equal(await db.contar(), 0);
  });

  test('siembra cuando SEED_ON_BOOT es "true"', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    const resultado = await sembrarSiCorresponde(db, { SEED_ON_BOOT: 'true' });

    assert.equal(resultado.insertados, 8);
    assert.equal(await db.contar(), 8);
  });

  // Queda prendido entre deploys: cada arranque posterior no debe duplicar.
  test('arrancar dos veces con la variable prendida no duplica', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    await sembrarSiCorresponde(db, { SEED_ON_BOOT: 'true' });
    const segunda = await sembrarSiCorresponde(db, { SEED_ON_BOOT: 'true' });

    assert.equal(segunda.insertados, 0);
    assert.equal(await db.contar(), 8);
  });
});
