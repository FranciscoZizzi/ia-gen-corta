'use strict';

const { createApp } = require('./app');
const { crearAlmacenamiento } = require('./storage');
const { sembrarSiCorresponde } = require('./seed');

// La plataforma de deploy fija el puerto. Hardcodear 3000 hace que no
// encuentre el servicio y el health check falle. Ver SPEC.md §8.
const PORT = process.env.PORT || 3000;

async function main() {
  const almacenamiento = crearAlmacenamiento();
  await almacenamiento.init();

  const sembrado = await sembrarSiCorresponde(almacenamiento);
  if (sembrado) {
    console.log(
      `Sembrado: ${sembrado.insertados} insertados, ${sembrado.omitidos} ya existían.`
    );
  }

  const app = createApp({ almacenamiento });

  const server = app.listen(PORT, () => {
    console.log(`Corta escuchando en :${PORT} (almacenamiento: ${almacenamiento.nombre})`);
  });

  for (const señal of ['SIGTERM', 'SIGINT']) {
    process.on(señal, () => {
      server.close(async () => {
        await almacenamiento.close();
        process.exit(0);
      });
    });
  }
}

main().catch((error) => {
  console.error('No se pudo arrancar Corta:', error.message);
  process.exit(1);
});
