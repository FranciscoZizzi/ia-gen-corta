'use strict';

const { CodigoDuplicadoError } = require('./storage/errores');

/**
 * Los links que la empresa ya venía usando cuando Corta guardaba todo en un
 * archivo JSON. Se conservan con sus clicks y fechas originales: son links
 * repartidos por mail y pegados en documentos, romperlos rompe a la gente.
 */
const LINKS_HEREDADOS = require('../seed/links.json');

/**
 * Inserta los links heredados en el almacenamiento configurado.
 *
 * Idempotente: se corre después de cada deploy, así que un código que ya
 * existe se omite en silencio. Nunca pisa un link vivo — sus clicks reales
 * son más nuevos y más ciertos que los del dataset original.
 */
async function sembrar(almacenamiento) {
  let insertados = 0;
  let omitidos = 0;

  for (const link of LINKS_HEREDADOS) {
    try {
      await almacenamiento.crear(link);
      // `crear` arranca en clicks 0; los históricos traen su propio conteo.
      for (let i = 0; i < link.clicks; i++) {
        await almacenamiento.registrarClick(link.codigo);
      }
      insertados++;
    } catch (error) {
      if (error instanceof CodigoDuplicadoError) {
        omitidos++;
        continue;
      }
      throw error;
    }
  }

  return { insertados, omitidos };
}

/**
 * Siembra sólo si SEED_ON_BOOT está activado.
 *
 * En producción no hay shell donde correr `npm run seed`, así que la carga
 * inicial ocurre al arrancar. Es opt-in a propósito: sembrar en cada boot sin
 * pedirlo sorprende a cualquiera que borre un link a mano.
 *
 * @returns {Promise<{insertados:number, omitidos:number}|null>} null si no correspondía
 */
async function sembrarSiCorresponde(almacenamiento, env = process.env) {
  if (env.SEED_ON_BOOT !== 'true') return null;
  return sembrar(almacenamiento);
}

module.exports = { sembrar, sembrarSiCorresponde, LINKS_HEREDADOS };
