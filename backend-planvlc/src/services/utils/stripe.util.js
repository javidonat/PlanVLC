import Stripe from "stripe";
import AppError from "./AppError.js";

// Cliente de Stripe con la clave secreta del .env (STRIPE_SECRET_KEY). Nunca va en el código ni en el frontend.
// Se crea la primera vez que se usa: sin la clave, el resto de la API funciona y solo falla el pago (503)
let client = null;

export const stripe = () => {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new AppError("Los pagos no están configurados (falta STRIPE_SECRET_KEY en el .env)", 503);
  client = new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 }); // reintenta solo los fallos de red (con la misma idempotency key)
  return client;
};

// Stripe trabaja en céntimos: 70,50 € → 7050
export const toCents = (amount) => Math.round(amount * 100);
