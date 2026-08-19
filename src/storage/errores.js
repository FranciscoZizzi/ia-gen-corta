'use strict';

/**
 * El almacenamiento rechazó un código porque ya existe.
 *
 * Es el almacenamiento el que garantiza la unicidad, no la aplicación: un
 * "chequear y después insertar" a nivel app tiene una ventana de carrera
 * entre las dos operaciones. Ver SPEC.md §7.
 */
class CodigoDuplicadoError extends Error {
  constructor(codigo) {
    super(`El código "${codigo}" ya existe`);
    this.name = 'CodigoDuplicadoError';
    this.codigo = codigo;
  }
}

module.exports = { CodigoDuplicadoError };
