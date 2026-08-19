'use strict';

const { CodigoDuplicadoError } = require('./errores');

/**
 * Almacenamiento en memoria. Se usa en los tests y como fallback de
 * desarrollo local cuando no hay DATABASE_URL.
 *
 * NO sirve para producción: los datos mueren con el proceso. Ver SPEC.md §6.
 *
 * @param {Array<object>} [inicial] links precargados, útil en tests
 */
function crearAlmacenamientoEnMemoria(inicial = []) {
  const links = new Map();

  for (const link of inicial) {
    links.set(link.codigo, { clicks: 0, ...link });
  }

  return {
    nombre: 'memory',

    async init() {},

    async crear({ codigo, url, creado }) {
      if (links.has(codigo)) throw new CodigoDuplicadoError(codigo);

      const link = { codigo, url, clicks: 0, creado };
      links.set(codigo, link);
      return { ...link };
    },

    async buscar(codigo) {
      const link = links.get(codigo);
      // Copia: quien consulta no puede mutar lo guardado sin pasar por la API.
      return link ? { ...link } : null;
    },

    /** Incrementa y devuelve el link actualizado, o null si no existe. */
    async registrarClick(codigo) {
      const link = links.get(codigo);
      if (!link) return null;

      link.clicks += 1;
      return { ...link };
    },

    async listar() {
      return [...links.values()].map((l) => ({ ...l }));
    },

    async contar() {
      return links.size;
    },

    async close() {},
  };
}

module.exports = { crearAlmacenamientoEnMemoria };
