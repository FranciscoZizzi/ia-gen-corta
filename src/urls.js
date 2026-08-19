'use strict';

const LARGO_MAXIMO = 2048;
const ESQUEMAS_PERMITIDOS = new Set(['http:', 'https:']);

/**
 * Valida la URL de destino. Ver SPEC.md §4.1.
 *
 * @returns {{ ok: true, url: string } | { ok: false, error: string }}
 */
function validarUrl(entrada) {
  if (typeof entrada !== 'string' || entrada.trim() === '') {
    return { ok: false, error: 'Falta la url' };
  }

  const url = entrada.trim();

  if (url.length > LARGO_MAXIMO) {
    return { ok: false, error: 'URL demasiado larga' };
  }

  let parseada;
  try {
    parseada = new URL(url);
  } catch {
    return { ok: false, error: 'URL inválida' };
  }

  // Aceptar otros esquemas convertiría a Corta en un vector de ataque:
  // `javascript:` sería XSS almacenado y `file:` leería el disco de quien
  // haga clic. El acortador presta su reputación a cada link que emite.
  if (!ESQUEMAS_PERMITIDOS.has(parseada.protocol)) {
    return { ok: false, error: 'Solo se aceptan URLs http o https' };
  }

  return { ok: true, url };
}

module.exports = { validarUrl, LARGO_MAXIMO };
