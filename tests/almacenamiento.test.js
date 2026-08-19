'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { crearAlmacenamientoEnMemoria } = require('../src/storage/memory');
const { CodigoDuplicadoError } = require('../src/storage/errores');

// SPEC §6 — contrato que toda implementación de almacenamiento debe cumplir.
describe('contrato de almacenamiento (memoria)', () => {
  test('crear y buscar devuelven el mismo link', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();

    const link = { codigo: 'abc1234', url: 'https://x.com', creado: '2026-01-01T00:00:00.000Z' };
    await db.crear(link);

    assert.deepEqual(await db.buscar('abc1234'), { ...link, clicks: 0 });
  });

  test('buscar un codigo inexistente devuelve null', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    assert.equal(await db.buscar('nada123'), null);
  });

  test('los codigos son case-sensitive', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    await db.crear({ codigo: 'abc1234', url: 'https://x.com', creado: new Date().toISOString() });

    assert.equal(await db.buscar('ABC1234'), null);
  });

  // SPEC §7 — la unicidad la garantiza el almacenamiento, no la aplicación
  test('crear un codigo repetido lanza CodigoDuplicadoError', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    const link = { codigo: 'abc1234', url: 'https://x.com', creado: new Date().toISOString() };
    await db.crear(link);

    await assert.rejects(
      () => db.crear({ ...link, url: 'https://otra.com' }),
      CodigoDuplicadoError
    );
  });

  test('registrarClick incrementa y devuelve el link actualizado', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    await db.crear({ codigo: 'abc1234', url: 'https://x.com', creado: new Date().toISOString() });

    assert.equal((await db.registrarClick('abc1234')).clicks, 1);
    assert.equal((await db.registrarClick('abc1234')).clicks, 2);
    assert.equal((await db.buscar('abc1234')).clicks, 2);
  });

  test('registrarClick sobre un codigo inexistente devuelve null', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    assert.equal(await db.registrarClick('nada123'), null);
  });

  test('buscar devuelve una copia: mutarla no afecta lo guardado', async () => {
    const db = crearAlmacenamientoEnMemoria();
    await db.init();
    await db.crear({ codigo: 'abc1234', url: 'https://x.com', creado: new Date().toISOString() });

    const copia = await db.buscar('abc1234');
    copia.clicks = 9999;

    assert.equal((await db.buscar('abc1234')).clicks, 0);
  });
});
