'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { levantarApp } = require('./helper');
const { generarCodigo, ALFABETO, RESERVADOS } = require('../src/codes');

// SPEC §3 — generación de códigos
describe('generarCodigo', () => {
  test('devuelve 7 caracteres del alfabeto declarado', () => {
    for (let i = 0; i < 200; i++) {
      const codigo = generarCodigo();
      assert.equal(codigo.length, 7);
      for (const c of codigo) assert.ok(ALFABETO.includes(c), `caracter fuera del alfabeto: ${c}`);
    }
  });

  test('nunca genera un codigo reservado', () => {
    for (let i = 0; i < 500; i++) {
      assert.ok(!RESERVADOS.has(generarCodigo()));
    }
  });

  test('no repite en 5000 generaciones', () => {
    const vistos = new Set();
    for (let i = 0; i < 5000; i++) vistos.add(generarCodigo());
    assert.equal(vistos.size, 5000);
  });
});

// SPEC §7 — "¿qué pasa si dos URLs reciben el mismo código?"
describe('colisiones de codigo', () => {
  let app;

  // Generador saboteado: los dos primeros links piden el MISMO código.
  before(async () => {
    const secuencia = ['choque1', 'choque1', 'choque1', 'distint'];
    let i = 0;
    app = await levantarApp({
      generarCodigo: () => secuencia[Math.min(i++, secuencia.length - 1)],
    });
  });
  after(async () => { await app.cerrar(); });

  test('el segundo link reintenta y termina con un codigo distinto', async () => {
    const primero = await app.crear('https://primera.com');
    const segundo = await app.crear('https://segunda.com');

    assert.equal(primero.res.status, 201);
    assert.equal(segundo.res.status, 201);
    assert.notEqual(segundo.body.codigo, primero.body.codigo);
  });

  test('ningun link queda inalcanzable ni pierde sus clicks', async () => {
    const primero = await app.almacenamiento.buscar('choque1');
    assert.equal(primero.url, 'https://primera.com');

    // El segundo sigue resolviendo a SU destino, no al del primero.
    const todos = await app.almacenamiento.listar();
    const segundo = todos.find((l) => l.url === 'https://segunda.com');
    assert.ok(segundo, 'el segundo link deberia existir');

    const res = await app.visitar(segundo.codigo);
    assert.equal(res.headers.get('location'), 'https://segunda.com');
  });

  test('no quedan codigos duplicados en el almacenamiento', async () => {
    const todos = await app.almacenamiento.listar();
    const codigos = todos.map((l) => l.codigo);
    assert.equal(new Set(codigos).size, codigos.length);
  });
});

// SPEC §7 — si el generador nunca cede, se responde 500, jamás un duplicado
describe('colision irresoluble', () => {
  let app;
  before(async () => {
    app = await levantarApp({ generarCodigo: () => 'siempre' });
  });
  after(async () => { await app.cerrar(); });

  test('tras agotar los reintentos responde 500 y no duplica', async () => {
    const primero = await app.crear('https://uno.com');
    assert.equal(primero.res.status, 201);

    const segundo = await app.crear('https://dos.com');
    assert.equal(segundo.res.status, 500);

    assert.equal(await app.almacenamiento.contar(), 1);
  });
});
