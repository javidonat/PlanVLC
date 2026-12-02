import { EXPIRATION_MINUTES, expirePendingOrders } from "./orders.service.js";

// Proceso de expiración: cada minuto busca reservas "pending_payment" con expiresAt pasado (no se pagaron
// en los 15 minutos) y las caduca: booking → expired, order → cancelled, payment → failed y las plazas
// apartadas vuelven a estar a la venta. Cada pedido va en su propia transacción (orders.service.js → expireOrder)
const INTERVAL_MS = 60 * 1000;

const run = async () => {
  try {
    const expired = await expirePendingOrders();
    if (expired) console.log(`⏱️  ${expired} pedido(s) sin pagar en ${EXPIRATION_MINUTES} min: caducados y plazas liberadas`);
  } catch (error) {
    console.error("Error en la expiración de reservas:", error);
  }
};

export const startExpirationJob = () => {
  void run(); // al arrancar, por si se quedó alguna caducada con el servidor apagado
  return setInterval(run, INTERVAL_MS);
};
