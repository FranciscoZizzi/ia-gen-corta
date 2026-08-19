# SPEC — Corta

Especificación funcional del acortador de URLs interno.

Este documento es el contrato: describe qué hace Corta, qué pasa en cada caso
borde y qué significa que "las estadísticas dicen la verdad". La batería de
tests en `tests/` se deriva de acá, y se escribe **antes** que la
implementación. Si el entendimiento cambia, primero se actualiza este archivo.

---

## 1. Qué es Corta

Un servicio HTTP que recibe una URL larga, devuelve un código corto, y
redirige a quien visite `/<codigo>` hacia la URL original, contando cada
visita.

---

## 2. Modelo de datos

Un **link** tiene exactamente estos campos:

| Campo    | Tipo               | Descripción                                       |
|----------|--------------------|---------------------------------------------------|
| `codigo` | string             | Identificador corto y único. Case-sensitive.      |
| `url`    | string             | URL de destino, tal cual la ingresó el usuario.   |
| `clicks` | entero >= 0        | Cantidad de redirecciones servidas.               |
| `creado` | string ISO-8601 UTC| Momento de creación.                              |

`codigo` es la clave primaria. **No pueden existir dos links con el mismo
código** — esto lo garantiza el almacenamiento, no la aplicación (ver §7).

---

## 3. Códigos cortos

- Alfabeto: `abcdefghijklmnopqrstuvwxyz0123456789` (36 caracteres, minúsculas).
- Longitud de los códigos nuevos: **7 caracteres**.
- Se generan con un RNG criptográfico (`crypto.randomInt`), no con
  `Math.random()`.
- Los códigos históricos de 3 caracteres (`a3k`, `9fz`, ...) **siguen siendo
  válidos** para lectura y redirección. Solo cambia lo que se genera de acá en
  adelante.
- Códigos reservados que nunca se generan ni se aceptan: `api`, `stats`,
  `index`, `favicon`, `health`, `robots`.

### Por qué 7 y no 3

Con 3 caracteres el espacio es `36^3 = 46.656`. Por la paradoja del
cumpleaños, la probabilidad de colisión llega al 50% alrededor de los **254
links**. Con 7 caracteres el espacio es `36^7 ≈ 78.400 millones`: el 50% de
colisión se alcanza recién cerca de los 330.000 links.

---

## 4. Endpoints

### 4.1 `POST /api/links` — crear un link corto

**Request** — `Content-Type: application/json`

```json
{ "url": "https://ejemplo.com/una/ruta/muy/larga" }
```

**Respuesta `201 Created`**

```json
{ "codigo": "k3m9x2a", "corta": "/k3m9x2a", "url": "https://ejemplo.com/una/ruta/muy/larga" }
```

`corta` es una ruta relativa a propósito: el front la concatena con
`window.location.origin`, así el mismo backend sirve en localhost y en
producción sin configuración de dominio.

**Casos borde**

| Situación                                   | Código | Cuerpo                                            |
|---------------------------------------------|--------|---------------------------------------------------|
| Falta `url` o es string vacío               | `400`  | `{ "error": "Falta la url" }`                     |
| Body no es JSON válido                      | `400`  | `{ "error": "JSON inválido" }`                    |
| `url` no parsea como URL absoluta           | `400`  | `{ "error": "URL inválida" }`                     |
| Esquema distinto de `http:` / `https:`      | `400`  | `{ "error": "Solo se aceptan URLs http o https" }`|
| `url` de más de 2048 caracteres             | `400`  | `{ "error": "URL demasiado larga" }`              |

Rechazar esquemas que no sean `http`/`https` no es cosmético: aceptar
`javascript:` o `data:` convierte a Corta en un vector de XSS almacenado, y
aceptar `file:` lo convierte en un lector del disco de quien haga clic.

**Nota:** URLs repetidas generan códigos distintos. Corta **no** deduplica:
dos personas que acortan la misma URL obtienen estadísticas separadas, que es
lo que esperan.

### 4.2 `GET /:codigo` — redirigir

**Éxito** — `302 Found` con header `Location: <url original>`.

Es `302` y no `301` **a propósito**. Un `301` queda cacheado por el navegador:
la segunda visita ni siquiera llega al servidor, y el contador se congela.
Con `301`, las estadísticas mienten por diseño.

El contador se incrementa y **se persiste antes** de mandar la respuesta. Si
la persistencia falla, se responde `500` y no se redirige: preferimos un error
visible antes que un click perdido en silencio.

**Casos borde**

| Situación                        | Resultado                                        |
|----------------------------------|--------------------------------------------------|
| El código no existe              | `404` con página HTML de "link no encontrado"    |
| El código es un archivo estático | Lo sirve el middleware estático; nunca llega acá |
| Código con formato imposible     | `404` (mismo trato que "no existe")              |

### 4.3 `GET /api/links/:codigo/stats` — estadísticas

**Respuesta `200 OK`**

```json
{ "codigo": "a3k", "url": "https://www.austral.edu.ar/ingenieria/", "clicks": 42, "creado": "2026-03-02T14:11:09.000Z" }
```

**Casos borde**

| Situación           | Código | Cuerpo                              |
|---------------------|--------|-------------------------------------|
| El código no existe | `404`  | `{ "error": "No existe ese link" }` |

Consultar las estadísticas **no** incrementa `clicks`. Solo `GET /:codigo`
cuenta.

### 4.4 `GET /api/health` — health check

`200` con `{ "ok": true, "storage": "postgres" | "memory" }`. Lo usa la
plataforma de deploy para saber si el servicio está vivo.

---

## 5. Qué significa "las estadísticas dicen la verdad"

Tres invariantes verificables:

1. **Durabilidad.** Después de N redirecciones a `/<codigo>`, una consulta a
   `/api/links/<codigo>/stats` devuelve exactamente `clicks_inicial + N`, aun
   si el proceso se reinicia entre medio. El incremento se escribe en el
   almacenamiento, no en una copia en memoria que se descarta.
2. **Atomicidad.** El incremento es un `UPDATE ... SET clicks = clicks + 1` en
   el motor de base de datos. Dos requests concurrentes suman dos, nunca uno.
   Un `leer → sumar → escribir` en la aplicación pierde clicks bajo
   concurrencia.
3. **Nada más cuenta.** Un `404`, un `400`, un GET a `stats`, o pedir un
   archivo estático no mueven el contador.

---

## 6. Almacenamiento

Corta habla con una interfaz de almacenamiento con dos implementaciones:

| Backend    | Cuándo se usa                       | Persistencia          |
|------------|-------------------------------------|-----------------------|
| `postgres` | Hay `DATABASE_URL` en el entorno    | Sobrevive redeploys   |
| `memory`   | No hay `DATABASE_URL` (dev y tests) | Se pierde al reiniciar|

**En producción es obligatorio `DATABASE_URL`.** Guardar los links en un
archivo dentro del contenedor los borra en cada deploy: el filesystem de un
contenedor es efímero. Ese era el problema real del `links.json` heredado.

`DATABASE_URL` viaja como variable de entorno. Nunca en el código, nunca en un
`.txt`, nunca en el repositorio.

Esquema:

```sql
CREATE TABLE IF NOT EXISTS links (
  codigo TEXT PRIMARY KEY,
  url    TEXT        NOT NULL,
  clicks INTEGER     NOT NULL DEFAULT 0,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 7. Qué pasa si dos URLs reciben el mismo código

**Nada malo.** La colisión se vuelve imposible de observar, en tres capas:

1. **Se vuelve improbable.** 7 caracteres en vez de 3 (§3).
2. **Se vuelve imposible.** `codigo` es `PRIMARY KEY`. Insertar un código ya
   existente falla en la base de datos, no queda un duplicado silencioso.
3. **Se vuelve invisible.** Ante una violación de unicidad, la aplicación
   genera otro código y reintenta, hasta **5 veces**. El usuario nunca se
   entera. Si los 5 intentos fallan (estadísticamente absurdo), responde `500`
   — nunca un duplicado.

Esto arregla el comportamiento heredado, donde la colisión sí era observable y
tóxica: el array se guardaba con dos entradas del mismo código, `find()`
devolvía siempre la primera, y el segundo link quedaba **inalcanzable para
siempre** mientras sus clicks se le sumaban al primero.

---

## 8. Configuración

| Variable       | Requerida | Default | Descripción                        |
|----------------|-----------|---------|------------------------------------|
| `PORT`         | no        | `3000`  | Puerto HTTP. La plataforma lo fija.|
| `DATABASE_URL` | en prod   | —       | Cadena de conexión a Postgres.     |

El puerto **debe** leerse de `PORT`. Un `3000` hardcodeado hace que la
plataforma de deploy no encuentre el servicio y el health check falle.

---

## 9. Comportamiento heredado que este documento corrige

Verificado ejecutando la app recibida, no leyéndola:

| # | Síntoma observado                                                        | Sección |
|---|--------------------------------------------------------------------------|---------|
| 1 | `GET /:codigo` devolvía `200` con la URL como texto plano. No redirigía. | §4.2    |
| 2 | `clicks` se incrementaba en memoria y nunca se guardaba: siempre `0`.    | §5      |
| 3 | `POST /api/links` aceptaba `no-soy-una-url` y `javascript:alert(1)`.     | §4.1    |
| 4 | `GET /api/links/:codigo/stats` no existía (`404`).                       | §4.3    |
| 5 | Códigos de 3 caracteres con `Math.random()` y sin chequeo de unicidad.   | §3, §7  |
| 6 | Puerto `3000` hardcodeado y datos en un archivo del contenedor.          | §6, §8  |
