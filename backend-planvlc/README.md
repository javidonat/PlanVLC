# PlanVLC · Backend

API REST de PlanVLC, una web de planes de ocio y actividades en Valencia (discotecas, tardeos, conciertos, deporte, actividades...). Construida con **Node.js + Express + MongoDB (Mongoose)**.

## Requisitos

- Node.js 18 o superior
- MongoDB en local (`mongodb://localhost:27017`) **en replica set** o una URI de MongoDB Atlas (Atlas ya lo es). El carrito usa transacciones, y MongoDB solo las permite en replica set: ver [MongoDB en replica set](#mongodb-en-replica-set)

## Puesta en marcha

```bash
npm install
cp .env.example .env     # y ajusta los valores si hace falta
npm run seed             # carga datos de ejemplo en las 9 colecciones
npm run dev              # desarrollo, con recarga automática (nodemon)
# o bien
npm start                # producción
```

El servidor arranca en `http://localhost:3000` (o el `PORT` que pongas en `.env`).

### MongoDB en replica set

Las transacciones (sesiones de MongoDB) solo funcionan si el servidor es un *replica set*. En local basta con uno de un solo nodo (`rs0`). Una sola vez:

**Windows, MongoDB instalado como servicio** (PowerShell **como administrador**):

```powershell
# 1. Añade el replica set al mongod.cfg del servicio
$cfg = (Get-ChildItem "C:\Program Files\MongoDB\Server\*\bin\mongod.cfg" | Select-Object -Last 1).FullName
Add-Content $cfg "`nreplication:`n  replSetName: rs0"
# 2. Reinicia el servicio
Restart-Service MongoDB
# 3. Inicia el replica set (solo la primera vez)
mongosh --quiet --eval "rs.initiate({ _id: 'rs0', members: [{ _id: 0, host: 'localhost:27017' }] })"
# 4. Comprueba: debe decir PRIMARY
mongosh --quiet --eval "rs.status().members[0].stateStr"
```

**Sin servicio** (arrancando `mongod` a mano): `mongod --dbpath <carpeta-de-datos> --replSet rs0` y después el paso 3.

**Docker**: `docker run -d --name mongo -p 27017:27017 mongo:7 --replSet rs0` y después el paso 3 con `docker exec -it mongo mongosh ...`.

La URI no cambia (`mongodb://localhost:27017/planvlc`); si quieres, puedes añadirle `?replicaSet=rs0`. Sin replica set, los cambios del carrito fallan con `Transaction numbers are only allowed on a replica set member or mongos`.

### Variables de entorno (`.env`)

| Variable | Descripción | Valor por defecto en `.env.example` |
|---|---|---|
| `PORT` | Puerto del servidor | `3000` |
| `MONGODB_URI` | Cadena de conexión a MongoDB. `planvlc` es el nombre de la base de datos | `mongodb://localhost:27017/planvlc` |
| `SECRET` | **Obligatoria.** Clave para firmar y verificar los JWT. Larga y aleatoria; nunca se sube a git | *(vacía)* |
| `JWT_EXPIRES_IN` | Caducidad del access token (`15m`, `1h`...) | `1h` |
| `REFRESH_TOKEN_DAYS` | Días que dura el refresh token | `7` |
| `STRIPE_SECRET_KEY` | Clave **secreta** de Stripe en modo de prueba (`sk_test_...`, Dashboard → Developers → API keys). Sin ella todo funciona menos el pago (`503`). Nunca se sube a git | *(vacía)* |
| `BOOKING_EXPIRATION_MINUTES` | (Opcional) Minutos que se guardan las plazas de un checkout sin pagar | `15` |
| `NODE_ENV` | (Opcional) Con `production`, Morgan usa el formato `combined` en vez de `dev` | *(no definida)* |

### Scripts

| Comando | Qué hace |
|---|---|
| `npm start` | Arranca el servidor con Node |
| `npm run dev` | Arranca con nodemon |
| `npm run seed` | **Borra** el contenido de las 9 colecciones y de las tablas de tokens (borrado real) y la antigua colección `eventos`, e inserta los datos de ejemplo |

## Arquitectura

Cada petición recorre las capas en este orden, y cada capa solo conoce a la siguiente:

```
routes → ctrls → services → repos → models → MongoDB
```

```
src/
├── server.js        Carga .env, conecta a MongoDB y arranca Express
├── app.js           Configura Express: helmet, morgan, cors, json, rutas, 404 y errores
├── seed.js          Datos iniciales de las 9 colecciones
├── config/db.js     Conexión a MongoDB
├── routes/          Define las URLs, valida la petición (Zod) y la manda al controlador
├── schemas/         Esquemas de validación de Zod (params y body)
├── ctrls/           Recibe req/res, llama al servicio, responde JSON
├── services/        Lógica de negocio (slugs, reglas del soft delete, comprobar relaciones)
│   └── utils/       AppError.js (error con código HTTP), slug.util.js (generateSlug),
│                    jwt.js (createToken / verifyToken) y password.js (hash con Argon2)
├── repos/           Único punto de acceso a MongoDB
├── models/          Esquemas de Mongoose (uno por colección)
└── middleware/
    ├── validate.js       Valida req.params / req.body con un esquema de Zod (400 si falla)
    ├── authentication.js Comprueba el JWT y deja el usuario en req.user (401 si falla)
    ├── authorization.js  isAdmin, authorizeRoles(...) y isOwnerOrAdmin (403 si no tiene permiso)
    └── errorHandler.js   Convierte cualquier error en JSON (se registra al final de app.js)
```

Todas las colecciones (`plans`, `sessions`, `categories`, `venues`, `organizers`, `roles`, `users` e `images`) tienen la API completa.

## Base de datos

MongoDB no necesita crear tablas: la base de datos y las colecciones se crean solas al insertar el primer documento (`npm run seed`). La estructura se define con los esquemas de Mongoose de `src/models/`.

### Colecciones

| Colección | Modelo | Qué representa |
|---|---|---|
| `plans` | `Plan` | La ficha general del plan (ej. "Tardeo Ruzafa") |
| `sessions` | `Session` | Cada fecha concreta de un plan, con precio, aforo y stock |
| `organizers` | `Organizer` | Quién organiza (discoteca, club, promotora, empresa) |
| `categories` | `Category` | Tipo de plan (Tardeo, Concierto, Deporte...) |
| `venues` | `Venue` | Sitios físicos (sala, estadio, recinto) |
| `images` | `Image` | Imágenes de cualquier entidad (portadas, galerías, logos, avatares) |
| `roles` | `Role` | admin, editor, organizer, user |
| `users` | `User` | Usuarios del sistema |
| `profiles` | `Profile` | Datos extendidos del usuario (1 a 1) |
| `refreshtokens` | `RefreshToken` | Sesiones abiertas (hash del refresh token) |
| `revokedtokens` | `RevokedToken` | Access tokens cerrados con logout (hash) |
| `comments` | `Comment` | Opiniones de los planes: valoración (1-5 estrellas) y texto |
| `likes` | `Like` | Likes de los usuarios a los planes (uno por usuario y plan) |
| `carts` | `Cart` | Carrito de cada usuario (uno por usuario, persistente) |
| `cartitems` | `CartItem` | Líneas del carrito: sesión (fecha) de un plan y cantidad |
| `idempotency_keys` | `IdempotencyKey` | Claves de idempotencia: la respuesta de cada `POST /api/cart/items`, `POST /api/checkout` y `POST /api/payments/:orderId/confirm` por usuario y clave (caducan a las 24 h) |
| `orders` | `Order` | Pedidos: `userId`, `amount` (total), `currency`, `status` (`pending`, `paid`, `cancelled`) |
| `order_items` | `OrderItem` | Líneas del pedido: la variante (`sessionId`), `quantity` y una copia del `price`, el título y la fecha al comprar |
| `payments` | `Payment` | Pago del pedido (uno por pedido): `amount`, `method` (`card`), `status` (`pending`, `paid`, `failed`), `stripePaymentIntentId` (su PaymentIntent de Stripe, uno por pedido) e `idempotencyKey` (la clave con la que se creó en Stripe) |
| `bookings` | `Booking` | Reservas (las entradas): una por línea del pedido con su `code`, `quantity`, `amount`, `expiresAt` (hasta cuándo se puede pagar) y `status` (`pending_payment`, `confirmed`, `expired`, `cancelled`) |

### Relaciones

Se guardan como **referencias** (`ObjectId`), el equivalente a una clave foránea de SQL. MongoDB no las valida, así que el servicio de planes comprueba que existan antes de guardar.

```
sessions.planId          → plans
plans.categoryIds[]      → categories
plans.organizerId        → organizers
plans.venueId            → venues
organizers.userIds[]     → users
users.roleId             → roles
comments.planId          → plans     (un plan tiene muchos comentarios: 1 a N)
comments.userId          → users     (un usuario escribe muchos comentarios: 1 a N)
likes.userId + planId    → users, plans (N a N entre usuarios y planes; índice único userId + planId)
carts.userId             → users     (1 a 1: un carrito por usuario)
cartitems.cartId         → carts     (un carrito tiene muchas líneas: 1 a N)
cartitems.sessionId      → sessions  (la variante: fecha, precio y stock; índice único cartId + sessionId)
cartitems.planId         → plans
idempotency_keys.userId  → users     (índice único userId + key; índice TTL en expiresAt)
orders.userId            → users     (un usuario tiene muchos pedidos: 1 a N)
order_items.orderId      → orders    (un pedido tiene muchas líneas: 1 a N)
order_items.sessionId    → sessions  (la variante comprada) · order_items.planId → plans
payments.orderId         → orders    (1 a 1: un pago por pedido, índice único)
bookings.orderId         → orders    (1 a N) · bookings.orderItemId → order_items · bookings.sessionId → sessions
images.entityId          → plans | venues | categories | organizers | users (según images.entityType)
```

**Imágenes.** La relación la guarda la imagen, no la entidad: `entityType` dice a qué colección pertenece y `entityId` a qué documento. `type` indica qué es (`cover`, `gallery`, `logo`, `avatar`) y `position` el orden dentro de la galería. Cada entidad solo admite sus tipos:

| `entityType` | Tipos permitidos |
|---|---|
| `plan` | `cover` (1), `gallery` (máx. 10) |
| `venue` | `cover`, `gallery` |
| `category` | `cover` |
| `organizer` | `logo` |
| `user` | `avatar` |

Los planes devuelven sus imágenes con los virtuals `coverImage` y `galleryImages` (virtual populate sobre `images`). Los virtuals solo traen las imágenes activas y no eliminadas.

Se **embebe** (dentro del propio documento) solo lo pequeño que no se reutiliza: `organizers.contact` y `venues.location` (coordenadas GeoJSON).

### Campos comunes (panel admin)

| Campo | Dónde | Notas |
|---|---|---|
| `isActive` | todas | Por defecto `true`. Se cambia desde el listado |
| `deletedAt` | todas | Por defecto `null`. Se rellena con la fecha al hacer soft delete |
| `status` | `plans` y `sessions` | `draft`, `published`, `cancelled`, `finished`. Por defecto `published`. Se cambia desde Edit |
| `status` | `categories` | `draft`, `published`, `archived`. Por defecto `published` |
| `status` | `venues` | `open`, `renovation` (en obras), `temporarily_closed`, `permanently_closed`. Por defecto `open` |
| `status` | `organizers` | `pending`, `verified`, `suspended`. Por defecto `pending` |
| `status` | `users` | `active`, `suspended`, `banned`. Por defecto `active` |

`status` describe la situación real del documento; `isActive` sigue siendo el interruptor del panel y `deletedAt` el soft delete. `roles`, `images` y `sessions` no necesitan más estados (las sesiones usan los mismos que los planes). Todos los estados están en `models/constants.js`.
| `createdAt`, `updatedAt` | todas | `timestamps: true` |

### Modelo `Plan`

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `title` | String | Sí | Máx. 150 caracteres |
| `slug` | String | Automático | Único. Se genera a partir del `title` al crear (ej. `tardeo-ruzafa`). Si ya existe (incluso en un plan desactivado o eliminado) se añade un sufijo (`tardeo-ruzafa-1`). Al editar el título se regenera, siempre único; si no cambia, se mantiene |
| `shortDescription` | String | No | Máx. 200 caracteres |
| `description` | String | Sí | |
| `categoryIds` | [ObjectId → Category] | Sí | Al menos 1, máximo 5 |
| `organizerId` | ObjectId → Organizer | No | `null` = sin organizador |
| `venueId` | ObjectId → Venue | Sí | |
| `coverImage` | Virtual → Image | No | Imagen con `entityType: "plan"`, `type: "cover"`. Se envía como `coverImageUrl` (URL o `null`) |
| `galleryImages` | Virtual → [Image] | No | Imágenes con `type: "gallery"`, por `position`. Se envía como `galleryImageUrls` (máx. 10) |
| `minAge` | Number | No | Por defecto `18` |
| `tags` | [String] | No | Máx. 10 |
| `status` | String | No | Por defecto `published` |
| `priceFrom` | Number | Automático | Precio mínimo de sus sesiones (`0` = gratis). Dato derivado, para no consultar `sessions` en el listado |
| `nextSessionAt` | Date | Automático | Fecha de la próxima sesión. Dato derivado |
| `isActive`, `deletedAt` | | Automático | Ver campos comunes |

`slug`, `priceFrom`, `nextSessionAt`, `isActive` y `deletedAt` los gestiona el servidor: si se envían en el body de un POST o PATCH, se ignoran.

> Un plan puede tener muchas sesiones. Cada vez que se crea, modifica, activa/desactiva o elimina una sesión, el servidor recalcula `priceFrom` y `nextSessionAt` del plan con sus próximas sesiones (activas, no eliminadas, no canceladas y que aún no han empezado). Si no le queda ninguna, `nextSessionAt` pasa a `null`.

### Modelo `Session`

`plans` es el producto (la ficha genérica) y `sessions` son sus **variantes**: lo que realmente se compra, con su propio SKU, precio, aforo y stock. En una tienda la variante sería la talla o el color; aquí es la fecha y la hora.

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `planId` | ObjectId → Plan | Sí | |
| `sku` | String | Sí | Único, en mayúsculas. Slug del plan + fecha y hora de inicio (hora de Valencia), ej. `TARDEO-RUZAFA-20251012-1700`. Se genera con `generateSku()` de `services/utils/slug.util.js` |
| `startDateTime` | Date | Sí | Siempre tipo `Date`, nunca texto |
| `endDateTime` | Date | No | Debe ser posterior al inicio |
| `price` | Number | No | Por defecto `0` (gratis) |
| `currency` | String | No | Por defecto `EUR` |
| `capacity` | Number | No | Aforo total. `null` = sin límite |
| `stock` | Number | No | Plazas disponibles. `null` = sin límite. No puede superar `capacity` |
| `bookedParticipants` | Number | No | Plazas vendidas (pagadas). Por defecto `0`. Las mueve el pago, no el panel |
| `reservedParticipants` | Number | No | Plazas apartadas en checkouts sin pagar (caducan a los 15 min). Por defecto `0` |
| `status` | String | No | `draft`, `published`, `cancelled`, `finished` o `full` (completa: la pone el pago al venderse todo el aforo). Por defecto `published` |

Plazas libres = `capacity - bookedParticipants - reservedParticipants` (y nunca más que `stock`).

### Datos de ejemplo (seed)

`npm run seed` crea 10 categorías, 5 lugares, 5 organizadores (verificados), 18 imágenes de Unsplash (portada y galería de cada plan), 4 roles, 1 usuario admin (`admin@planvlc.com` / `Admin1234`, **cámbiala**), 5 planes y 6 sesiones. "Tardeo Ruzafa" tiene 2 sesiones para mostrar un plan recurrente.

## Endpoints (`shop`): tienda pública

Lo que usan el home y el shop del frontend. **No piden token** y solo devuelven lo que se puede enseñar: activo, no eliminado y publicado (organizadores no suspendidos y lugares no cerrados definitivamente).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/shop/categories` | Categorías (carrusel del home y filtro) |
| GET | `/api/shop/organizers` | Organizadores (carrusel del home y filtro) |
| GET | `/api/shop/venues` | Lugares (carrusel del home y filtro) |
| GET | `/api/shop/plans` | Planes paginados. Query params opcionales y combinables: `category`, `organizer`, `venue` (slugs; se pueden poner varios separados por comas, `?category=tardeo,concierto`, y vale cualquiera de ellos), `minPrice` y `maxPrice` (precio "desde" del plan, en euros), `search` (contiene el texto en el título, sin distinguir mayúsculas), `sort` (`popular` = más visitados, por defecto; `likes` = más gustados; `recent`, `date`, `price_asc`, `price_desc`, `name`), `page` (por defecto 1) y `limit` (por defecto 6, máximo 50). Devuelve `{ ok, total, page, limit, totalPages, data }`. Cada plan lleva `soldOut: true` si tiene próximas fechas pero no quedan plazas en ninguna |
| GET | `/api/shop/sessions` | Sesiones de un mes para la vista calendario: `month` (`AAAA-MM`; sin él, el mes de la primera sesión que viene) y los mismos filtros que `/plans`. Devuelve `{ ok, month, total, data }` |
| GET | `/api/shop/plans/:slug` | Detalle del plan, con sus categorías, organizador, lugar, portada y galería. Cada consulta suma una visita (`views`, para el orden "más visitados") |
| GET | `/api/shop/plans/:slug/sessions` | Sus próximas sesiones (variantes) publicadas: fechas de inicio y fin, aforo, plazas libres y precio |

- **Query dinámica**: el controlador pasa `req.query` (ya validado con Zod en `schemas/shop.schema.js`) al servicio, que pone la página y el límite por defecto; el repositorio (`repos/shop.repo.js`) parte de los planes visibles y solo añade las condiciones de los filtros que lleguen. La búsqueda se escapa para que sea texto literal.
- **Índices** (`models/plan.model.js`): uno para los planes visibles ordenados por fecha de creación y uno por cada filtro (`categoryIds`, `organizerId`, `venueId`) junto a `status`, `isActive` y `deletedAt`. Las sesiones usan el índice `planId + startDateTime`. Las categorías tienen `isActive + deletedAt + name` para sus listados.
- Parámetros no válidos (id mal escrito, `page=0`...) → `400`. Plan que no existe o no está publicado → `404`.

## Endpoints (`plans`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Comprueba que el servidor está vivo |
| GET | `/api/plans` | Lista todos los planes (activos, desactivados y eliminados), por `nextSessionAt` ascendente. Query params opcionales (listado del panel): `search` (título), `status`, `state` (`active`, `inactive`, `deleted`), `category`, `organizer`, `venue` (ids), `sort` (`date` por defecto, `recent`, `title`, `price_asc`, `price_desc`, `popular`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages`, y `total` es el total de resultados |
| GET | `/api/plans/active` | Lista solo los planes activos |
| GET | `/api/plans/deleted` | Lista solo los planes eliminados (soft delete) |
| GET | `/api/plans/slug/:slug` | Devuelve un plan activo por su slug |
| GET | `/api/plans/:id` | Devuelve un plan activo por su id de MongoDB |
| POST | `/api/plans` | Crea un plan |
| PATCH | `/api/plans/:id` | Modifica solo los campos enviados (incluido `status`) |
| PATCH | `/api/plans/:id/active` | Activa o desactiva un plan. Body: `{ "isActive": true }`. No funciona con planes eliminados (`409`) |
| PATCH | `/api/plans/:id/softdelete` | Borrado lógico: `isActive = false` y `deletedAt = ahora`. Si tiene alguna sesión no eliminada → `409` |

Todas las respuestas, incluidas las de `/active` y `/softdelete`, traen las relaciones ya cargadas (`populate`): `categoryIds` trae `{ _id, name, slug }`, `venueId` trae `{ _id, name, city, neighborhood }`, `organizerId` trae `{ _id, name, slug }`, `coverImage` trae `{ _id, url, alt }` (o `null`) y `galleryImages` trae `[{ _id, url, alt, position }]`. Al enviar datos (POST/PATCH) las relaciones se envían como ids y las imágenes como URLs (`coverImageUrl`, `galleryImageUrls`).

Las rutas de `plans` aún **no piden token**: de momento solo están protegidas `users`, `roles` y `profiles` (ver [Autenticación](#autenticación-jwt)). Las peticiones de ejemplo están en [`postman.md`](./postman.md).

## Endpoints (`sessions`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar). Las respuestas traen el plan poblado en `planId` (`{ _id, title, slug, status, isActive }`).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/sessions` | Todas (activas, desactivadas y eliminadas), por `startDateTime`. Query params opcionales (listado del panel): `search` (título del plan o SKU), `status`, `state` (`active`, `inactive`, `deleted`), `plan` (id), `sort` (`date` por defecto, `date_desc`, `recent`, `price_asc`, `price_desc`), `page` y `limit` (por defecto 10, máximo 100). Con `month` (`AAAA-MM`) devuelve todas las de ese mes sin paginar (vista calendario) |
| GET | `/api/sessions/active` | Solo activas |
| GET | `/api/sessions/deleted` | Solo eliminadas |
| GET | `/api/sessions/:id` | Una sesión activa |
| POST | `/api/sessions` | Crea. Obligatorios: `planId` y `startDateTime`. Opcionales: `endDateTime`, `price`, `capacity`, `stock`, `status`. El `sku` se genera solo; si no se envía `stock`, se pone igual que `capacity` |
| PATCH | `/api/sessions/:id` | Modifica los campos enviados. `planId` no se puede cambiar. Si cambia `startDateTime`, cambia el `sku` |
| PATCH | `/api/sessions/:id/active` | Activa o desactiva. Eliminada → `409` |
| PATCH | `/api/sessions/:id/softdelete` | Borrado lógico |

Validaciones (Zod en `schemas/sessions.schema.js` y, en los PATCH, también en el servicio con los datos ya guardados): fechas en ISO, `endDateTime` posterior a `startDateTime`, `price`, `capacity` y `stock` no negativos (aforo y stock enteros, `null` = sin límite) y `stock` ≤ `capacity`. Además, en el servicio: la fecha de inicio no puede estar en el pasado (al crear o al cambiar la fecha) y `capacity` no puede superar el aforo del lugar del plan (si el lugar tiene aforo). No puede haber dos sesiones del mismo plan a la misma hora (mismo SKU → `409`).

**Integridad con las reservas**: si la sesión tiene plazas vendidas o reservadas (`bookedParticipants + reservedParticipants > 0`), no se puede eliminar, desactivar, cancelar ni pasar a borrador, el aforo no puede bajar de esas plazas y el stock no puede superar las libres → `409`. Desactivar y eliminar llevan la comprobación en el mismo `findOneAndUpdate`, y al editar se guarda solo si lo vendido no ha cambiado desde que se comprobó (si alguien compra a la vez → `409`, recarga y vuelve a guardar).

## Endpoints (`venues`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/venues` | Todos (activos, desactivados y eliminados), por nombre. Query params opcionales (listado del panel): `search` (nombre, barrio o ciudad), `status`, `state` (`active`, `inactive`, `deleted`), `sort` (`name` por defecto, `name_desc`, `recent`, `capacity_desc`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages` |
| GET | `/api/venues/active` | Solo activos y no eliminados (`_id`, `name`, `city`, `neighborhood`) |
| GET | `/api/venues/deleted` | Solo eliminados |
| GET | `/api/venues/:id` | Un lugar activo |
| POST | `/api/venues` | Crea. Obligatorio: `name`. Opcionales: `address`, `neighborhood`, `city`, `province`, `postalCode` (5 números), `capacity`, `latitude` + `longitude`, `status`, `coverImageUrl`, `galleryImageUrls` |
| PATCH | `/api/venues/:id` | Modifica los campos enviados. `latitude: null` y `longitude: null` quitan la ubicación |
| PATCH | `/api/venues/:id/active` | Activa o desactiva. Eliminado → `409` |
| PATCH | `/api/venues/:id/softdelete` | Borrado lógico. Si hay algún plan no eliminado en el lugar → `409` |

Las coordenadas se envían como `latitude` y `longitude` (las dos o ninguna) y se guardan en `location` (GeoJSON, `[longitud, latitud]`). Las fotos se guardan en `images` (`entityType: "venue"`) y las respuestas las traen en `coverImage` y `galleryImages`.

## Endpoints (`organizers`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/organizers` | Todos (activos, desactivados y eliminados), por nombre. Query params opcionales (listado del panel): `search` (nombre), `status`, `type`, `state` (`active`, `inactive`, `deleted`), `sort` (`name` por defecto, `name_desc`, `recent`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages` |
| GET | `/api/organizers/active` | Solo activos y no eliminados (`_id`, `name`, `slug`) |
| GET | `/api/organizers/deleted` | Solo eliminados |
| GET | `/api/organizers/:id` | Un organizador activo |
| POST | `/api/organizers` | Crea. Obligatorio: `name`. Opcionales: `type`, `description`, `contact` (`{ email, phone, website, instagram }`), `userIds` (usuarios que lo gestionan), `status`, `logoImageUrl`. El `slug` se genera a partir del nombre |
| PATCH | `/api/organizers/:id` | Modifica los campos enviados (`contact` se sustituye entero). Si cambia el nombre, se regenera el `slug` |
| PATCH | `/api/organizers/:id/active` | Activa o desactiva. Eliminado → `409` |
| PATCH | `/api/organizers/:id/softdelete` | Borrado lógico. Si tiene algún plan no eliminado → `409` |

El logo se guarda en `images` (`entityType: "organizer"`, `type: "logo"`) y las respuestas lo traen en `logo`. `userIds` llega poblado (`{ _id, name, email }`); al enviarlo, el servidor comprueba que los usuarios existen.

## Autenticación (cookies: access token + refresh token)

Los clientes se registran desde la web (`/register`, siempre con el rol `user`); el resto de roles los asigna un admin desde `/api/users`. El login vale para clientes y admin.

La sesión va en **dos cookies `httpOnly`** que pone el backend (el JavaScript del navegador no puede leerlas):

| Cookie | Qué es | Dura | Se envía a |
|---|---|---|---|
| `access_token` | JWT firmado con `SECRET` | `JWT_EXPIRES_IN` (1h) | `/api` (todas las rutas) |
| `refresh_token` | Texto aleatorio de 128 caracteres | `REFRESH_TOKEN_DAYS` (7 días) | `/api/auth` (solo refresh y logout) |

Las dos son `sameSite: lax` (protege de CSRF) y `secure` en producción (solo HTTPS). En la base de datos **nunca se guarda un token**, solo su hash SHA-256.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/register` | Body: `name`, `email`, `password` (8-72 caracteres, con letras y números). Crea un cliente (rol `user`) con su perfil. **No inicia sesión**. Email repetido → `409` |
| POST | `/api/auth/login` | Body: `email`, `password`. Pone las dos cookies y devuelve el usuario: `{ _id, name, email, role, avatar }` |
| POST | `/api/auth/refresh` | Con la cookie `refresh_token`. Cookies nuevas (rotación: el refresh token anterior deja de valer). Si falta, no existe, está revocado o ha caducado → `401` y se borran las cookies |
| POST | `/api/auth/logout` | Revoca los dos tokens y borra las cookies |
| GET | `/api/auth/me` | Con la cookie `access_token`. El usuario de la sesión: `{ _id, name, email, role, avatar }` |

- **Tablas**: `refreshtokens` (`tokenHash`, `userId`, `expiresAt`, `revokedAt`): las sesiones abiertas. `revokedtokens` (`tokenHash`, `userId`, `expiresAt`): access tokens cerrados con logout (el JWT sigue siendo válido hasta que caduca, así que se guarda aquí y `authenticate` ya no lo acepta). Las dos tienen un índice TTL en `expiresAt`: MongoDB borra los documentos cuando el token ya habría caducado.
- **Rotación**: cada refresh token vale una sola vez. Si llega uno ya usado, alguien lo ha copiado: se cierran todas las sesiones de ese usuario.
- **Token** (`services/utils/jwt.js`): `createToken` firma con `SECRET` (HS256) el id del usuario (`sub`), `email`, `role` y un id único (`jti`), y caduca según `JWT_EXPIRES_IN`. `verifyToken` comprueba la firma, la caducidad y que lleve `email` y `role`. Los refresh tokens y los hashes están en `services/utils/tokens.js`.
- **Contraseñas** (`services/utils/password.js`): hash con Argon2id; nunca se guardan en claro.
- **`authenticate`** (`middleware/authentication.js`): lee el access token de `req.cookies.access_token` (cookie-parser) y, además de la firma y la caducidad, comprueba en la base de datos que el usuario sigue activo, con `status: "active"`, con su rol activo, y que su email y su rol coinciden con los del token. También rechaza los tokens revocados (logout). Si no → `401 Autenticación requerida` (el frontend llama entonces a `/api/auth/refresh`).
- **`isAdmin` / `authorizeRoles(...)`** (`middleware/authorization.js`): RBAC por rol. Si el rol no está permitido → `403 No tienes permiso para acceder a este recurso`.
- **`isOwnerOrAdmin(param)`**: ABAC. El usuario solo accede a lo suyo (`req.user.id === :userId`); un admin, a todo.
- Login con email o contraseña incorrectos → `401` (mismo mensaje en los dos casos). Usuario desactivado, suspendido, bloqueado o con el rol desactivado → `403`.

| Rutas | Quién puede |
|---|---|
| `/api/users/*`, `/api/roles/*` | Solo `admin` |
| `/api/profiles/:userId` | El propio usuario o un `admin` |
| `POST /api/comments` | Cualquier usuario logueado |
| `PATCH /api/comments/:id/softdelete` | El autor del comentario o un `admin` |
| `GET /api/comments/summary` | Solo `admin` |
| `POST/DELETE /api/likes`, `GET /api/likes/me` | Cualquier usuario logueado (sobre sus propios likes) |
| `/api/cart/*` | Solo rol `user` (solo su propio carrito). El admin gestiona, no compra |
| `POST /api/checkout` | Solo rol `user` |
| `GET /api/orders/me` | Cualquier usuario logueado (solo sus propios pedidos) |
| `POST /api/payments/:orderId/intent` y `/confirm` | Solo rol `user` (solo sus propios pedidos) |
| `GET /api/orders`, `GET /api/bookings` | Solo `admin` |
| Resto | Abiertas (sin cambios por ahora) |

## Endpoints (`comments`): opiniones de los planes

Cada comentario tiene `planId`, `userId` (el autor), `rating` (entero de 1 a 5), `text` (3 a 1000 caracteres), `isActive`, `deletedAt` y fechas. Un usuario puede dejar varios comentarios en el mismo plan.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/comments?plan=<slug>&page=&limit=` | Público. Comentarios visibles del plan, los más nuevos primero, con el autor (`userId: { _id, name, profile: { avatar } }`) y `stats: { count, average, distribution: { 5, 4, 3, 2, 1 }, recommendPercent }` (`recommendPercent`: % de opiniones con 4 o 5 estrellas) |
| POST | `/api/comments` | Logueado (`authenticate`). Body `{ planId, rating, text }`. El autor es siempre el usuario de la sesión. El plan tiene que estar publicado → si no, `404` |
| PATCH | `/api/comments/:id/softdelete` | Logueado. Borrado lógico. Solo el autor o un admin: si no → `403 Solo puedes borrar tus propios comentarios` |
| GET | `/api/comments/summary` | Solo admin. Por cada plan con comentarios: `{ planId, title, slug, count, average, lastCommentAt }` |

El resumen y el sentimiento de las opiniones los hace el servicio de IA (`POST /api/ai/reviews-analysis`, a través de la API Gateway). La IA no accede a la base de datos: el frontend le pasa los comentarios que ya ha cargado.

## Endpoints (`likes`)

Es una tabla intermedia usuario ↔ plan con un índice único `{ userId, planId }`: un usuario no puede dar dos likes al mismo plan, aunque lleguen dos peticiones a la vez. El usuario sale siempre de la sesión (cookie), nunca del body ni de la URL. Quitar un like borra el documento. Al dar o quitar un like se guarda el total en el plan (`likesCount`), que es lo que usa el orden `likes` ("más gustados") de la tienda.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/likes/:planId` | Público. `{ planId, count }` |
| GET | `/api/likes/me` | Logueado. Planes a los que has dado like, el último primero, con `planId: { _id, title, slug, shortDescription, priceFrom, coverImage }` |
| POST | `/api/likes` | Logueado. Body `{ planId }` → `201 { planId, liked: true, count }`. Si ya le habías dado like → `409` |
| DELETE | `/api/likes/:planId` | Logueado. Quita tu like → `{ planId, liked: false, count }`. Si no lo habías dado → `404` |

Sin sesión → `401`. El plan tiene que estar publicado → si no, `404`.

## Endpoints (`cart`): carrito

Un carrito por usuario (`carts`) con sus líneas (`cartitems`). Cada línea es una **sesión** (la variante del plan: fecha, precio y stock) y una cantidad. El usuario sale siempre de la cookie. Todas las rutas responden con el carrito completo y recalculado:

`{ _id, items: [{ _id, plan, session, quantity, unitPrice, subtotal, available, issue }], totalItems, total, currency, hasIssues, maxQuantity }`

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/cart` | Tu carrito |
| POST | `/api/cart/items` | Body `{ sessionId, quantity? }` (1 por defecto). Cabecera **`Idempotency-Key`** obligatoria (un UUID por cada "añadir"). Si esa sesión ya está, **no se duplica**: se suma la cantidad (`201` línea nueva, `200` cantidad sumada) |
| PUT | `/api/cart/items/:id` | Body `{ quantity?, sessionId? }`: cambia la cantidad y/o la fecha (otra sesión **del mismo plan**; si esa fecha ya estaba, se juntan las dos líneas) |
| DELETE | `/api/cart/items/:id` | Quita la línea |
| DELETE | `/api/cart/clear` | Vacía el carrito |

Reglas (`services/cart.service.js`):
- **Precios y totales** se calculan siempre en el backend con el precio actual de cada sesión: el frontend solo manda sesión y cantidad (si manda un precio, se ignora). `subtotal = precio × cantidad`, `total` y `totalItems` solo cuentan las líneas disponibles.
- **Disponibilidad**: solo se pueden añadir sesiones publicadas, activas, que no han empezado y de un plan publicado (si no → `404 Esta fecha ya no está disponible`).
- **Overbooking**: no se pueden pedir más entradas de las plazas que quedan (`stock`; `null` = sin límite) ni más de 10 por fecha → `409`. El stock no se descuenta al añadir: se descontará en el checkout. Si después baja el stock o la fecha pasa, `GET` marca la línea con `available: false` e `issue` (y no cuenta en el total).
- Una línea de otro usuario → `404 Esta línea no está en tu carrito`. Sin sesión → `401`.

**Concurrencia (bloqueo pesimista con transacciones, `carts.version`)**. Cada cambio del carrito (`POST`, `PUT`, `DELETE`) va dentro de una **transacción** de MongoDB (`repos/utils/transaction.util.js`) y lo primero que hace es **bloquear el carrito**: escribe en él (`findOneAndUpdate({ userId }, { $inc: { version: 1 } }, { session })`, `lockCart` en `repos/cart.repo.js`). MongoDB no tiene `SELECT ... FOR UPDATE`; el equivalente es escribir en el documento dentro de la transacción, porque queda bloqueado para escritura hasta el commit:
- Si llega otra petición que quiere cambiar el mismo carrito, choca con el bloqueo (`WriteConflict`) y `withTransaction` la repite entera cuando la primera termina: **espera su turno** y lee lo que ha dejado la otra. Así dos "añadir" a la vez nunca se pisan (`qty++` correcto) y el máximo y las plazas se comprueban siempre con los datos reales.
- Todo o nada: si algo falla a mitad (p. ej. al juntar dos líneas en un cambio de fecha), se deshacen todos los cambios de la transacción.
- `version` sube en 1 con cada cambio: es el campo que se escribe para bloquear.

**Idempotencia (`idempotency_keys`, `middleware/idempotency.js`)**. `POST /api/cart/items` es la única ruta del carrito que no es idempotente (suma). El frontend manda en `Idempotency-Key` un UUID por cada "Añadir al carrito" y lo reutiliza si tiene que repetir la petición (corte de red, timeout):
- Primera vez: se guarda `{ userId, key, method, path, requestHash, status: "processing" }`. Si va bien, se guarda también la respuesta (`status: "completed"`, `statusCode`, `response`); si falla, se borra la clave para poder reintentar.
- Misma clave otra vez: se devuelve la respuesta guardada **sin volver a sumar** (cabecera `Idempotent-Replayed: true`). Si la primera aún no ha terminado → `409`; si la clave llega con otro body → `422`. Sin cabecera o con formato no válido → `400`.
- Las claves son de cada usuario (índice único `userId + key`) y MongoDB las borra solas a las 24 h (índice TTL en `expiresAt`).

El carrito va separado de los pedidos y no guarda precios: al comprar, el checkout copia el precio de ese momento en `order_items`.

## Endpoints (`checkout` y `orders`): compras

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/checkout` | Logueado. Cabecera **`Idempotency-Key`** obligatoria (si se repite, no se compra dos veces). Convierte tu carrito en un pedido pendiente de pago y aparta las plazas 15 minutos → `201` con el pedido completo |
| POST | `/api/payments/:orderId/intent` | Rol `user` (solo tu pedido pendiente). Crea o reutiliza el **PaymentIntent** de Stripe del pedido → `200 { clientSecret, status }` (`status: "paid"` si ya estaba pagado, `"free"` si es gratis). Si ha caducado → `409` |
| POST | `/api/payments/:orderId/confirm` | Rol `user`. Cabecera **`Idempotency-Key`** obligatoria. Consulta el PaymentIntent en Stripe y, si está cobrado, confirma el pedido → `200`. Si ya estaba pagado → `200` "Este pedido ya estaba pagado". Sin cobrar → `402`. Caducado → `409` |
| GET | `/api/orders/me` | Logueado. Tus pedidos ("Mis compras"), los más nuevos primero. Opcional: `page`, `limit` |
| GET | `/api/orders` | Solo admin. Todos los pedidos con el usuario (`userId: { name, email }`). Opcional: `status`, `page`, `limit` |
| GET | `/api/bookings` | Solo admin. Listado de reservas con el usuario, el plan y la fecha. Opcional: `status`, `page`, `limit` |

Cada pedido viene con sus líneas, su pago y sus reservas: `{ _id, userId, amount, currency, status, createdAt, items: [...], payment, bookings: [...] }`.

Hay tres flujos (`services/orders.service.js`) y cada uno va en **una transacción**: si falla cualquier paso, MongoDB deshace todo.

**1. Checkout** (`POST /api/checkout`). Empieza bloqueando el carrito (igual que los cambios del carrito):
1. Validar: el carrito tiene líneas (si no → `400`) y todas se pueden comprar: usuario activo (ya lo comprueba `authenticate`), sesión publicada, activa y futura, cantidad válida (1 a 10) y plazas suficientes (si no → `409` con el motivo).
2. Apartar las plazas de cada sesión en **una operación atómica** con la condición en el filtro (`reserveSeats` en `repos/orders.repo.js`): solo si `capacity - bookedParticipants - reservedParticipants >= cantidad` (y `stock >= cantidad`) → `reservedParticipants += cantidad` y `stock -= cantidad`. Si otra compra se ha llevado las plazas → `409` y no hay overbooking.
3. Crear el `Order` (`pending`), sus `OrderItems` con el precio de ahora, el `Payment` (`pending`) y los `Bookings` (`pending_payment`, con `expiresAt` = ahora + 15 min y su código, ej. `PVLC-3F9A1C2B`).
4. Vaciar el carrito.

**2. Confirmación del pago** (`confirmPayment`, la usa `POST /api/payments/:orderId/confirm` cuando Stripe dice que está cobrado, y la podrá usar el webhook de Stripe):
1. Idempotencia: `payment` `pending` → `paid` en una sola operación condicionada. Si ya estaba `paid`, no hace nada más (no suma las plazas dos veces).
2. `order` `pending` → `paid`.
3. `bookings` `pending_payment` → `confirmed`, solo si no han caducado (si no → `409` y se deshace también el pago).
4. Plazas apartadas → vendidas: `bookedParticipants += n`, `reservedParticipants -= n`. Si se llena el aforo, la sesión pasa a `full`.

**3. Expiración** (`services/expiration.job.js`, se ejecuta al arrancar y cada minuto): las reservas `pending_payment` con `expiresAt` pasado → `booking` `expired`, `order` `cancelled`, `payment` `failed` y se liberan las plazas (`reservedParticipants -= n`, `stock += n`). Después se cancela su PaymentIntent en Stripe para que ya no se pueda cobrar.

**Pago con Stripe** (`services/payments.service.js`): Stripe es **solo la capa de pago**. No cambia la lógica de pedidos ni recalcula importes, y el backend es el único que decide los estados:
1. `POST /api/payments/:orderId/intent`: valida que el pedido es tuyo, está `pending` y no ha caducado, y crea el PaymentIntent con el `amount` ya calculado en el checkout (en céntimos). Se crea con la idempotency key `planvlc-order-<orderId>` y se guarda en el `Payment` (`stripePaymentIntentId`, `idempotencyKey`): **un único PaymentIntent por pedido**. Si ya existe (doble click, refresh, reintento) se reutiliza. Los pedidos gratis no pasan por Stripe.
2. El frontend cobra la tarjeta con Stripe.js (`stripe.confirmCardPayment(clientSecret)`): la tarjeta nunca pasa por nuestro backend.
3. `POST /api/payments/:orderId/confirm`: consulta el PaymentIntent **en Stripe** (no se fía del frontend) y solo si está `succeeded`, es de ese pedido y el importe cobrado coincide, ejecuta `confirmPayment` (idempotente y en una transacción). Si Stripe cobró pero la reserva ya había caducado, se devuelve el dinero (refund) → `409`.
4. Preparado para el webhook: `settleIntent(payment, paymentIntent)` hace la comprobación y la confirmación, y el webhook `payment_intent.succeeded` podrá llamarlo igual.

**Concurrencia**: MongoDB no tiene `SERIALIZABLE` ni `SELECT ... FOR UPDATE`, así que las plazas nunca se comprueban con `find()` → validar → `save()`: cada cambio es una operación atómica condicionada. Los cambios de estado también lo son (`pending` → `paid` solo si sigue `pending`), así un pago y una expiración a la vez no pueden pisarse.

**Reintentos** (`repos/utils/transaction.util.js`): si dos transacciones chocan (`TransientTransactionError`), se reintenta hasta **3 veces** con espera exponencial (100, 200 y 400 ms). Si sigue fallando → `409` "Hay mucha gente comprando a la vez. Vuelve a intentarlo en unos segundos".

## Endpoints (`profiles`)

Datos extendidos del usuario (`User 1 → 1 Profile`): `firstName`, `lastName`, `phone`, `bio` y `avatar` (URL de la imagen; por defecto un robot de [DiceBear](https://www.dicebear.com/styles/bottts/) distinto para cada usuario). El perfil apunta al usuario (`profiles.userId`), no al revés. Cada usuario tiene su perfil: se crea vacío al crear el usuario (`POST /api/users` y el seed).

**Integridad referencial**: el perfil sigue a su usuario. Al activar o desactivar el usuario (`PATCH /api/users/:id/active`) se activa o desactiva su perfil (`profiles.isActive`), y al eliminarlo (`PATCH /api/users/:id/softdelete`) el perfil también queda eliminado (`isActive: false`, `deletedAt`).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/profiles` | Solo admin. Todos los perfiles (también desactivados y eliminados), con `userId` poblado (`name`, `email`), los más nuevos primero. Query params opcionales (listado del panel): `search` (nombre o email del usuario, nombre, apellidos o teléfono del perfil), `state` (`active`, `inactive`, `deleted`), `sort` (`recent` por defecto, `oldest`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages` |
| GET | `/api/profiles/:userId` | El perfil del usuario (vacío si aún no tiene) |
| PATCH | `/api/profiles/:userId` | Modifica los campos enviados (`null` = vaciar; en `avatar`, volver al robot). Si no tenía perfil, se crea |

## Endpoints (`users`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar). Las respuestas traen el rol poblado en `roleId` (`{ _id, name }`) y **nunca** el `passwordHash`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/users` | Todos (activos, desactivados y eliminados), por nombre. Query params opcionales (listado del panel): `search` (nombre o email), `status`, `role` (id), `state` (`active`, `inactive`, `deleted`), `sort` (`name` por defecto, `name_desc`, `recent`, `last_login`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages` |
| GET | `/api/users/active` | Solo activos y no eliminados (`_id`, `name`, `email`) |
| GET | `/api/users/deleted` | Solo eliminados |
| GET | `/api/users/:id` | Un usuario activo |
| POST | `/api/users` | Crea el usuario y su perfil vacío. Obligatorios: `name`, `email` (único), `password` (8 a 72 caracteres) y `roleId`. Opcional: `status` |
| PATCH | `/api/users/:id` | Modifica los campos enviados. `password` solo si se quiere cambiar. Si el usuario no tenía perfil, se crea |
| PATCH | `/api/users/:id/active` | Activa o desactiva. Eliminado → `409` |
| PATCH | `/api/users/:id/softdelete` | Borrado lógico. Si gestiona algún organizador no eliminado → `409` |

**Solo para admin** (token de un usuario con rol `admin`; sin token → `401`, otro rol → `403`). La contraseña llega en claro y el servidor guarda solo su hash con Argon2id (igual que el seed). Email repetido → `409`; rol que no existe → `400`. El avatar es el del perfil: se cambia con `PATCH /api/profiles/:userId` y las respuestas lo traen en `profile.avatar`.

## Endpoints (`roles`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/roles` | Todos (activos, desactivados y eliminados), por nombre |
| GET | `/api/roles/active` | Solo activos y no eliminados (`_id`, `name`, `description`) |
| GET | `/api/roles/deleted` | Solo eliminados |
| GET | `/api/roles/:id` | Un rol activo |
| POST | `/api/roles` | Crea. Obligatorio: `name` (único, se guarda en minúsculas; solo letras, números, `-` y `_`). Opcionales: `description`, `permissions` (`["plans:read", ...]`) |
| PATCH | `/api/roles/:id` | Modifica los campos enviados |
| PATCH | `/api/roles/:id/active` | Activa o desactiva. Eliminado → `409` |
| PATCH | `/api/roles/:id/softdelete` | Borrado lógico. Si hay usuarios no eliminados con ese rol → `409` |

## Endpoints (`categories`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar).

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/categories` | Todas (activas, desactivadas y eliminadas), por nombre. Query params opcionales (listado del panel): `search` (nombre), `status`, `group`, `state` (`active`, `inactive`, `deleted`), `sort` (`name` por defecto, `name_desc`, `recent`), `page` y `limit` (por defecto 10, máximo 100). Con `page` devuelve además `page`, `limit` y `totalPages` |
| GET | `/api/categories/active` | Solo activas y no eliminadas (`_id`, `name`, `slug`) |
| GET | `/api/categories/deleted` | Solo eliminadas |
| GET | `/api/categories/:id` | Una categoría activa |
| POST | `/api/categories` | Crea. Obligatorio: `name`. Opcionales: `description`, `icon`, `group`, `status`, `coverImageUrl` |
| PATCH | `/api/categories/:id` | Modifica los campos enviados. Si cambia el nombre, se regenera el `slug` |
| PATCH | `/api/categories/:id/active` | Activa o desactiva. Eliminada → `409` |
| PATCH | `/api/categories/:id/softdelete` | Borrado lógico. Si la usa algún plan no eliminado → `409` |

La portada se envía como `coverImageUrl` y se guarda en `images` (`entityType: "category"`); las respuestas la traen en `coverImage`.

## Endpoints (`images`)

Funcionan igual que los de planes (mismo formato de respuesta, soft delete y reglas de activar/desactivar). Sirven para ver y gestionar desde el panel todas las imágenes; los formularios de planes, lugares, categorías, organizadores y usuarios siguen guardando las suyas con las URLs.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/images` | Todas (activas, desactivadas y eliminadas), por entidad, tipo y posición |
| GET | `/api/images/active` | Solo activas y no eliminadas (`_id`, `url`, `alt`) |
| GET | `/api/images/deleted` | Solo eliminadas |
| GET | `/api/images/:id` | Una imagen activa |
| POST | `/api/images` | Crea. Obligatorios: `url`, `entityType`, `entityId` y `type`. Opcionales: `alt`, `position` |
| PATCH | `/api/images/:id` | Modifica `url`, `alt`, `type` o `position`. La entidad no se puede cambiar |
| PATCH | `/api/images/:id/active` | Activa o desactiva. Eliminada → `409` |
| PATCH | `/api/images/:id/softdelete` | Borrado lógico |

Las respuestas traen `entityName`: el nombre (o el título, si es un plan) del documento al que pertenece la imagen. Validaciones en el servicio: el `type` tiene que ser uno de los permitidos para su `entityType` (tabla de arriba) y la entidad tiene que existir (`400`). Cada documento puede tener como mucho una imagen activa de tipo `cover`, `logo` o `avatar` y 10 de tipo `gallery`: si se supera al crear, al cambiar el tipo o al activar → `409`.

## Endpoints de solo lectura (opciones del formulario de planes)

Devuelven solo los documentos activos y no eliminados, con los mismos campos que el `populate` de los planes.

| Método | Ruta | Campos de cada elemento |
|---|---|---|
| GET | `/api/categories/active` | `_id`, `name`, `slug` |
| GET | `/api/venues/active` | `_id`, `name`, `city`, `neighborhood` |
| GET | `/api/organizers/active` | `_id`, `name`, `slug` |
| GET | `/api/images/active` | `_id`, `url`, `alt` |

Formato: `{ "ok": true, "total": 10, "data": [ ... ] }`.

### Id o slug

Hay dos rutas distintas: `GET /api/plans/:id` (el `:id` debe ser un ObjectId, 24 caracteres hexadecimales; si no, `400`) y `GET /api/plans/slug/:slug` (si no existe, `404`).

### Soft delete

La API **no borra documentos**. `PATCH /:id/softdelete` marca el plan como inactivo (`isActive: false`) y guarda la fecha en `deletedAt`. El documento sigue en la base de datos, pero desaparece de las búsquedas por id o slug (responden `404`). Tampoco se puede modificar con `PATCH /:id`. Si se repite el borrado responde `404` y `deletedAt` conserva la fecha original.

### Integridad referencial

MongoDB no tiene claves foráneas, así que el servidor lo comprueba a mano (en los services) en estos momentos:

1. **Al crear o modificar**: los ids relacionados tienen que existir, estar activos y no estar eliminados (`repos/refs.repo.js`). Si no → `400`.
2. **Al eliminar**: no se puede eliminar un documento que otro necesita (si no, ese otro se quedaría apuntando a algo borrado). Se avisa con `409` y se puede desactivar en su lugar.
3. **Al desactivar** (`PATCH /:id/active` con `false`): no se puede desactivar un documento que usa otro **activo** (por ejemplo, una categoría con planes activos o un plan con sesiones activas). Se avisa con `409`: primero hay que desactivar o cambiar los que dependen de él.
4. **Al activar** (`PATCH /:id/active` con `true`): no se puede activar un documento si alguno de los que necesita está desactivado (por ejemplo, un plan cuya categoría está desactivada o una sesión de un plan desactivado). Se avisa con `409`.

Así nunca hay un documento activo apuntando a otro desactivado.

| Relación | Al crear/modificar/activar | Al eliminar o desactivar el relacionado |
|---|---|---|
| `plans.categoryIds` → `categories` | Las categorías existen y están activas | Eliminar: categoría usada por algún plan → `409`. Desactivar: usada por algún plan activo → `409` |
| `plans.venueId` → `venues` | El lugar existe y está activo | Lugar con planes (activos, al desactivar) → `409` |
| `plans.organizerId` → `organizers` | El organizador existe y está activo | Organizador con planes (activos, al desactivar) → `409` |
| `sessions.planId` → `plans` | El plan existe y está activo (y no se puede cambiar) | Plan con sesiones (activas, al desactivar) → `409` |
| `users.roleId` → `roles` | El rol existe y está activo | Rol con usuarios (activos, al desactivar) → `409` |
| `organizers.userIds` → `users` | Los usuarios existen y están activos | Usuario que gestiona organizadores (activos, al desactivar) → `409` |
| `images.entityId` → plan, lugar, categoría, organizador o usuario | La entidad existe (aunque esté desactivada) | Las imágenes forman parte del documento: se quedan con él como historial |

Solo cuentan los documentos no eliminados: un lugar que solo usan planes ya eliminados sí se puede eliminar. Y al desactivar solo cuentan los activos: un lugar que solo usan planes desactivados sí se puede desactivar.

### Reglas de negocio con `status`

Además de la integridad referencial, el `status` de un documento limita con qué se puede relacionar algo **nuevo**. Lo que ya estaba relacionado se queda aunque luego cambie de estado (sirve de historial). Si no se cumple → `400`.

| Al crear o modificar | No se permite |
|---|---|
| Plan: `categoryIds` | Añadir una categoría `archived` |
| Plan: `venueId` | Elegir un lugar `permanently_closed` |
| Plan: `organizerId` | Elegir un organizador `suspended` |
| Sesión: crear | Crear sesiones en un plan `cancelled` o `finished` |
| Sesión: `status` | Poner en `draft` o `published` una sesión de un plan `cancelled` o `finished` |
| Organizador: `userIds` | Añadir un usuario `suspended` o `banned` |

Cambiar el `status` de un documento nunca se bloquea por los que dependen de él: se puede cancelar un plan con sesiones o archivar una categoría que usan planes.

**Un plan eliminado no se puede recuperar por la API**: `PATCH /:id/active` (con `true` o `false`) responde `409` si el plan tiene `deletedAt`. Un plan desactivado (sin `deletedAt`) sí se puede volver a activar o eliminar. Su slug sigue reservado: ningún plan nuevo puede usarlo.

### Modificar datos

`PATCH /:id` cambia solo los campos que se envían y deja el resto como estaba. Debe llevar al menos un campo. En POST y PATCH solo se aceptan `title`, `shortDescription`, `description`, `categoryIds`, `organizerId`, `venueId`, `coverImageUrl`, `galleryImageUrls`, `minAge`, `tags` y `status`; cualquier otro se ignora.

Las imágenes se sincronizan con la lista recibida: las URLs que ya tenía el plan se conservan (y se reordenan), las nuevas se crean y las que faltan se eliminan con soft delete. Si no se envían `coverImageUrl` / `galleryImageUrls`, las imágenes no se tocan; `null` quita la portada y `[]` vacía la galería.

### Validaciones

Se validan en tres niveles:

1. **Rutas (Zod).** `middleware/validate.js` comprueba `params` y `body` con los esquemas de `schemas/plans.schema.js` antes de llegar al controlador: campos obligatorios, ids con formato de ObjectId, URLs de imagen (`http`/`https`), longitudes, `minAge` entero ≥ 0, `status` válido. Los campos que no están en el esquema se descartan y los textos se recortan (`trim`).
2. **Servicio.** Comprueba que los ids de `categoryIds`, `venueId` y `organizerId` **existen** y no están eliminados (MongoDB no lo hace solo). Si no, `400`.
3. **Modelo (Mongoose).** Última barrera: obligatorios, enums y números no negativos.

Si algo falla, la API responde `400` con un `message` que junta los problemas y un array `errors` con `{ field, message }` por cada uno.

### Formato de las respuestas

Éxito, lista (`200`):

```json
{ "ok": true, "total": 5, "data": [ { "_id": "...", "title": "...", "slug": "..." } ] }
```

Éxito, un plan (`200`; `201` al crear):

```json
{ "ok": true, "data": { "_id": "...", "title": "...", "slug": "..." } }
```

POST y los PATCH añaden además un campo `message` (por ejemplo `"Plan creado correctamente"`). `softdelete` devuelve en `data` el plan ya desactivado.

Error:

```json
{ "ok": false, "status": 404, "message": "Plan no encontrado" }
```

Los errores de validación añaden `errors`:

```json
{
  "ok": false,
  "status": 400,
  "message": "La edad mínima no puede ser negativa",
  "errors": [{ "field": "minAge", "message": "La edad mínima no puede ser negativa" }]
}
```

Los errores se lanzan con `new AppError(message, statusCode)` (en `services/utils/AppError.js`); el middleware `errorHandler` los convierte en esta respuesta. También traduce errores de Mongoose, JSON mal formado y claves duplicadas.

| Código | Cuándo |
|---|---|
| 400 | Falla la validación (`:id` inválido, campos obligatorios, estado no válido, relación que no existe, `isActive` no booleano...), el body no es un JSON válido o un PATCH va vacío |
| 404 | El plan no existe, está inactivo o eliminado (GET por id/slug o PATCH), o la ruta no existe |
| 409 | Se intenta activar/desactivar un plan eliminado, o hay un conflicto con un valor único (slug) que no se ha podido resolver |
| 500 | Error interno del servidor (en producción no se muestra el mensaje interno) |

CORS está abierto (`cors()` sin restricciones), por lo que el frontend Angular puede consumir la API desde `http://localhost:4200`.
