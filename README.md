# Corta

Acortador de URLs interno. Pegás una URL larga, te devuelve un link corto, y
cuenta cuántas veces lo usaron.

```
POST /api/links              →  { "codigo": "k3m9x2a", "corta": "/k3m9x2a" }
GET  /k3m9x2a                →  302 hacia la URL original, +1 click
GET  /api/links/k3m9x2a/stats →  { clicks, url, creado }
```

## Correrlo en local

```bash
npm install
npm start
```

Queda en http://localhost:3000. Sin `DATABASE_URL` usa un almacenamiento en
memoria: alcanza para probar, y se borra al cerrar el proceso.

Con Postgres:

```bash
cp .env.example .env      # completá DATABASE_URL
DATABASE_URL=postgres://... npm start
DATABASE_URL=postgres://... npm run seed   # carga los links históricos
```

## Tests

```bash
npm test
```

47 tests, sin dependencias de desarrollo: corren con el runner que trae Node.
No necesitan base de datos ni un servidor levantado.

## Qué hay en cada archivo

```
SPEC.md                 El contrato. Qué hace cada endpoint, qué pasa en cada
                        caso borde, y qué significa que las estadísticas digan
                        la verdad. Se lee antes que el código.

src/
  server.js             Entrypoint: elige el almacenamiento y escucha en $PORT.
  app.js                Las rutas de Express. Recibe sus dependencias por
                        argumento, lo que permite testearlas aisladas.
  codes.js              Generación de códigos cortos.
  urls.js               Validación de la URL de destino.
  seed.js               Carga de los links heredados.
  storage/
    index.js            Elige backend según haya o no DATABASE_URL.
    memory.js           En memoria. Dev y tests.
    postgres.js         Producción. Es el que sobrevive a un redeploy.
    errores.js          CodigoDuplicadoError.

public/                 El front: acortar (index.html) y estadísticas
                        (stats.html). HTML y JS a mano, sin build step.

tests/                  La batería derivada de SPEC.md.
seed/links.json         Los 8 links que la empresa ya usaba. Dataset inicial,
                        no una base de datos viva.
scripts/seed.js         `npm run seed`.
```

## Configuración

| Variable       | Requerida | Default | Para qué                            |
|----------------|-----------|---------|-------------------------------------|
| `PORT`         | no        | `3000`  | Puerto HTTP. La plataforma lo fija. |
| `DATABASE_URL` | en prod   | —       | Conexión a Postgres.                |
| `SEED_ON_BOOT` | no        | —       | En `true`, carga los links históricos al arrancar. |

`SEED_ON_BOOT` existe porque la plataforma de deploy no da shell donde correr
`npm run seed`. Es idempotente: dejarla prendida no duplica nada.

`DATABASE_URL` es una credencial: vive en las variables de entorno de la
plataforma. No en el código, no en un `.txt`, no en el repositorio.

## Decisiones que suelen sorprender

- **El redirect es `302`, no `301`.** Un `301` queda cacheado por el navegador:
  la segunda visita nunca llega al servidor y el contador se congela. Con
  `301` las estadísticas mienten por diseño.
- **Los códigos son de 7 caracteres, no de 3.** Con 3 el espacio es 46.656 y
  la probabilidad de colisión llega al 50% a los ~254 links.
- **La unicidad la impone la base de datos, no la aplicación.** Un "chequear y
  después insertar" tiene una ventana de carrera. Ver SPEC.md §7.
- **Corta no deduplica URLs.** Dos personas que acortan la misma URL reciben
  códigos distintos y estadísticas separadas, que es lo que esperan.
- **Solo se aceptan `http` y `https`.** Aceptar `javascript:` convertiría a
  Corta en un vector de XSS almacenado.

## Estado del proyecto

Heredado sin documentación ni control de versiones. El primer commit del repo
es la carpeta tal cual llegó; todo lo que vino después es un diff visible
sobre eso. Los seis defectos que traía están listados en SPEC.md §9, con la
observación que probó cada uno.

Pendiente, heredado de las notas del desarrollador anterior: códigos
personalizados del tipo `/mi-promo`.
