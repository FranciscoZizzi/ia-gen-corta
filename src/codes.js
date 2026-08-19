'use strict';

const { randomInt } = require('node:crypto');

const ALFABETO = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Longitud de los códigos nuevos. Con 3 caracteres (lo heredado) el espacio
 * era 36^3 = 46.656 y la probabilidad de colisión llegaba al 50% a los ~254
 * links. Con 7 el espacio es ~78.400 millones. Ver SPEC.md §3.
 */
const LARGO = 7;

/** Rutas que la app usa para otra cosa; un código nunca puede pisarlas. */
const RESERVADOS = new Set(['api', 'stats', 'index', 'favicon', 'health', 'robots']);

/**
 * Genera un código corto con un RNG criptográfico.
 *
 * `Math.random()` no sirve acá: su estado es predecible, así que un tercero
 * podría enumerar los códigos que va a emitir el servicio y leer los links
 * internos de la empresa antes que sus destinatarios.
 */
function generarCodigo() {
  let codigo;
  do {
    codigo = '';
    for (let i = 0; i < LARGO; i++) {
      codigo += ALFABETO[randomInt(ALFABETO.length)];
    }
  } while (RESERVADOS.has(codigo));
  return codigo;
}

module.exports = { generarCodigo, ALFABETO, LARGO, RESERVADOS };
