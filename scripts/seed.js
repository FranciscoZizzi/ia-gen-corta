#!/usr/bin/env node
'use strict';

// Carga los links heredados en el almacenamiento configurado.
// Uso: npm run seed   (con DATABASE_URL apuntando a la base destino)

const { crearAlmacenamiento } = require('../src/storage');
const { sembrar } = require('../src/seed');

async function main() {
  const almacenamiento = crearAlmacenamiento();
  await almacenamiento.init();

  const { insertados, omitidos } = await sembrar(almacenamiento);
  console.log(
    `Sembrado sobre ${almacenamiento.nombre}: ${insertados} insertados, ${omitidos} ya existían.`
  );

  await almacenamiento.close();
}

main().catch((error) => {
  console.error('Falló el sembrado:', error.message);
  process.exit(1);
});
