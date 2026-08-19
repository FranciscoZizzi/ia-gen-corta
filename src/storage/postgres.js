'use strict';

const { Pool } = require('pg');
const { CodigoDuplicadoError } = require('./errores');

const VIOLACION_DE_UNICIDAD = '23505';

/**
 * Almacenamiento en Postgres. Es el backend de producción: los links y sus
 * clicks tienen que sobrevivir a un redeploy, y el filesystem de un
 * contenedor no sobrevive. Ver SPEC.md §6.
 */
function crearAlmacenamientoPostgres(connectionString) {
  const pool = new Pool({
    connectionString,
    // Railway expone Postgres con un certificado propio; verificarlo contra
    // las CAs públicas falla. La conexión sigue siendo TLS.
    ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
  });

  return {
    nombre: 'postgres',

    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS links (
          codigo TEXT PRIMARY KEY,
          url    TEXT        NOT NULL,
          clicks INTEGER     NOT NULL DEFAULT 0,
          creado TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
    },

    async crear({ codigo, url, creado }) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO links (codigo, url, creado) VALUES ($1, $2, $3)
           RETURNING codigo, url, clicks, creado`,
          [codigo, url, creado]
        );
        return aLink(rows[0]);
      } catch (error) {
        // La unicidad la impone la PRIMARY KEY, no un SELECT previo: no hay
        // ventana de carrera entre chequear y escribir.
        if (error.code === VIOLACION_DE_UNICIDAD) throw new CodigoDuplicadoError(codigo);
        throw error;
      }
    },

    async buscar(codigo) {
      const { rows } = await pool.query(
        'SELECT codigo, url, clicks, creado FROM links WHERE codigo = $1',
        [codigo]
      );
      return rows[0] ? aLink(rows[0]) : null;
    },

    /**
     * Busca e incrementa en una sola sentencia atómica. Un
     * `SELECT` + `UPDATE ... SET clicks = <valor leído> + 1` pierde clicks
     * cuando dos visitas caen a la vez. Ver SPEC.md §5.2.
     */
    async registrarClick(codigo) {
      const { rows } = await pool.query(
        `UPDATE links SET clicks = clicks + 1 WHERE codigo = $1
         RETURNING codigo, url, clicks, creado`,
        [codigo]
      );
      return rows[0] ? aLink(rows[0]) : null;
    },

    async listar() {
      const { rows } = await pool.query(
        'SELECT codigo, url, clicks, creado FROM links ORDER BY creado DESC'
      );
      return rows.map(aLink);
    },

    async contar() {
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM links');
      return rows[0].n;
    },

    async close() {
      await pool.end();
    },
  };
}

/** `creado` viaja como Date desde pg; el contrato dice string ISO-8601. */
function aLink(fila) {
  return { ...fila, creado: new Date(fila.creado).toISOString() };
}

module.exports = { crearAlmacenamientoPostgres };
