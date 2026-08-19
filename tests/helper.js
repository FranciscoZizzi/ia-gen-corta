'use strict';

const http = require('node:http');
const { createApp } = require('../src/app');
const { crearAlmacenamientoEnMemoria } = require('../src/storage/memory');

/**
 * Levanta la app en un puerto efímero y devuelve helpers para hablarle.
 * Cada test usa su propia instancia, así no comparten estado.
 *
 * @param {object} [opciones]
 * @param {object} [opciones.almacenamiento] backend a usar (default: memoria vacía)
 * @param {function} [opciones.generarCodigo] generador inyectado, para forzar colisiones
 */
async function levantarApp(opciones = {}) {
  const almacenamiento =
    opciones.almacenamiento || crearAlmacenamientoEnMemoria();
  await almacenamiento.init();

  const app = createApp({
    almacenamiento,
    generarCodigo: opciones.generarCodigo,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    base,
    almacenamiento,

    /** POST /api/links. `cuerpo` crudo permite mandar JSON inválido a propósito. */
    async crear(url, { cuerpoCrudo } = {}) {
      const res = await fetch(`${base}/api/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: cuerpoCrudo !== undefined ? cuerpoCrudo : JSON.stringify({ url }),
      });
      return { res, body: await leerJson(res) };
    },

    /** GET /:codigo sin seguir la redirección: queremos ver el 302 en crudo. */
    visitar(codigo) {
      return fetch(`${base}/${codigo}`, { redirect: 'manual' });
    },

    async stats(codigo) {
      const res = await fetch(`${base}/api/links/${codigo}/stats`);
      return { res, body: await leerJson(res) };
    },

    async cerrar() {
      await new Promise((resolve) => server.close(resolve));
      await almacenamiento.close();
    },
  };
}

async function leerJson(res) {
  const texto = await res.text();
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

module.exports = { levantarApp };
