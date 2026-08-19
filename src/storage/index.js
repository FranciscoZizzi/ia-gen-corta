'use strict';

const { crearAlmacenamientoEnMemoria } = require('./memory');
const { crearAlmacenamientoPostgres } = require('./postgres');

/**
 * Elige el backend según el entorno. Ver SPEC.md §6.
 *
 * La credencial llega por DATABASE_URL. Nunca se hardcodea ni se escribe en
 * un archivo del repositorio.
 */
function crearAlmacenamiento(env = process.env) {
  if (env.DATABASE_URL) {
    return crearAlmacenamientoPostgres(env.DATABASE_URL);
  }

  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Falta DATABASE_URL. En producción los datos van a Postgres: el ' +
        'filesystem de un contenedor se borra en cada deploy.'
    );
  }

  return crearAlmacenamientoEnMemoria();
}

module.exports = { crearAlmacenamiento };
