import { EXPIRATION_MINUTES, expirePendingOrders } from "./orders.service.js";
import { cancelIntents } from "./payments.service.js";

// Proceso de expiración: cada minuto busca reservas "pending_payment" con expiresAt pasado (no se pagaron
// en los 15 minutos) y las caduca: booking → expired, order → cancelled, payment → failed y las plazas
// apartadas vuelven a estar a la venta. Cada pedido va en su propia transacción (orders.service.js → expireOrder).
// Después se cancelan en Stripe sus PaymentIntents, para que ya no se puedan cobrar
const INTERVAL_MS = 60 * 1000;

const run = async () => {
  try {
    const expired = await expirePendingOrders();
    if (!expired.length) return;
    console.log(`⏱️  ${expired.length} pedido(s) sin pagar en ${EXPIRATION_MINUTES} min: caducados y plazas liberadas`);
    await cancelIntents(expired);
  } catch (error) {
    console.error("Error en la expiración de reservas:", error);
  }
};

export const startExpirationJob = () => {
  void run(); // al arrancar, por si se quedó alguna caducada con el servidor apagado
  return setInterval(run, INTERVAL_MS);
};
