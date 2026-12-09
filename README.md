# PlanVLC

Web de planes y eventos en Valencia: tienda pública con carrito, compra de entradas con reserva de plazas durante 15 minutos y pago con tarjeta (Stripe), y panel de administración para gestionar planes, sesiones, lugares, organizadores, categorías, opiniones, usuarios, pedidos y reservas.

## Proyectos

| Carpeta | Qué es | Puerto | Tecnología |
|---|---|---|---|
| `frontend-planvlc` | La web (tienda, Mi cuenta y panel admin) | 4200 | Angular 20, Signals, TailwindCSS, Stripe.js |
| `gateway-planvlc` | API Gateway: la única puerta de entrada del frontend. Reenvía `/api/ai/*` al servicio de IA y el resto al backend | 4000 | Express |
| `backend-planvlc` | API REST: planes, sesiones, carrito, checkout, pedidos, pagos con Stripe, usuarios... | 3000 | Express, Mongoose (MongoDB), Zod, Stripe |
| `ai-planvlc` | Servicio de IA (chat del plan y análisis de opiniones). Solo lo llama la gateway | 3001 | Express, OpenRouter |

```
Navegador (4200) ──► Gateway (4000) ──► Backend (3000) ──► MongoDB (replica set)
                                   └──► IA (3001)          └──► Stripe
```

Cada proyecto tiene su `README.md` con el detalle: el del backend explica la base de datos, todos los endpoints, el checkout, el pago y las reglas de negocio.

## Requisitos

- Node.js 20 o superior
- MongoDB **en replica set** (las transacciones del carrito, el checkout y el pago lo necesitan). Cómo activarlo en local: `backend-planvlc/README.md` → "MongoDB en replica set"
- Cuenta de Stripe en **modo de prueba** (claves en Dashboard → Developers → API keys)
- Clave de OpenRouter para la IA (opcional: sin ella funciona todo menos la IA)

## Puesta en marcha

1. Instala las dependencias de cada proyecto:

   ```
   cd backend-planvlc && npm install
   cd ../gateway-planvlc && npm install
   cd ../ai-planvlc && npm install
   cd ../frontend-planvlc && npm install
   ```

2. Crea el `.env` de cada servicio copiando su `.env.example` y rellénalo. **Los `.env` no se suben nunca a git.**
   - `backend-planvlc/.env`: `MONGODB_URI`, `SECRET` (JWT) y `STRIPE_SECRET_KEY` (`sk_test_...`)
   - `gateway-planvlc/.env` y `ai-planvlc/.env`: el mismo `GATEWAY_SECRET` en los dos, y en la IA `OPENROUTER_API_KEY`
   - La clave **pública** de Stripe (`pk_test_...`) va en `frontend-planvlc/src/environments/environment.ts`

3. Carga los datos de ejemplo (borra la base de datos y crea el admin, planes y sesiones):

   ```
   cd backend-planvlc
   npm run seed
   ```

4. Arranca los cuatro, cada uno en su terminal:

   ```
   cd backend-planvlc && npm run dev
   cd gateway-planvlc && npm run dev
   cd ai-planvlc && npm run dev
   cd frontend-planvlc && npm start
   ```

5. Abre http://localhost:4200

## Usuarios

- **Admin:** `admin@planvlc.com` / `Admin1234` (lo crea el seed). Gestiona desde el panel; no compra.
- **Usuario:** regístrate desde la web. Es el único que puede usar el carrito, hacer el checkout y pagar.

## Compra y pago

1. El usuario añade entradas al carrito y pulsa "Finalizar compra" (`POST /api/checkout`): se crean el pedido, sus líneas, el pago y las reservas, y las plazas quedan **apartadas 15 minutos**.
2. Se abre la ventana de pago: el backend crea (o reutiliza) un único PaymentIntent de Stripe para el pedido (`POST /api/payments/:orderId/intent`) y Stripe.js cobra la tarjeta.
3. El backend lo comprueba en Stripe (`POST /api/payments/:orderId/confirm`) y confirma las entradas: las plazas pasan de reservadas a vendidas.
4. Si no se paga en 15 minutos, la reserva caduca y las plazas vuelven a estar a la venta.

Todo es transaccional e idempotente: doble click, reintentos, recargar la página o pagar justo cuando caduca no cobran dos veces ni venden de más.

### Tarjetas de prueba de Stripe

| Caso | Número | Fecha | CVC |
|---|---|---|---|
| Pago correcto | `4242 4242 4242 4242` | cualquiera futura (ej. `12/30`) | cualquiera (ej. `123`) |
| Tarjeta rechazada | `4000 0000 0000 0002` | cualquiera futura | cualquiera |
