import ordersRepo from "../repos/orders.repo.js";
import { confirmPayment, getOrder } from "./orders.service.js";
import AppError from "./utils/AppError.js";
import { stripe, toCents } from "./utils/stripe.util.js";

// Stripe (PaymentIntents) SOLO como capa de pago. No toca la lógica de pedidos: el checkout sigue creando el
// pedido, el pago y las reservas, y la confirmación sigue siendo confirmPayment (orders.service.js).
// El backend es la única autoridad: los importes salen del pedido y el estado solo cambia si Stripe dice
// "succeeded" al consultarlo desde aquí (nunca por lo que diga el frontend).
//
//   1. POST /api/payments/:orderId/intent  → crea (o reutiliza) UN PaymentIntent por pedido y devuelve su client_secret
//   2. El frontend cobra la tarjeta con stripe.confirmCardPayment(client_secret)
//   3. POST /api/payments/:orderId/confirm → consulta el PaymentIntent en Stripe y, si está cobrado, confirmPayment

// El pedido (solo su dueño) y su pago
const findOwnOrder = async (user, orderId) => {
  const order = await ordersRepo.findOrderById(orderId);
  if (!order || String(order.userId) !== String(user.id)) throw new AppError("Pedido no encontrado", 404);
  const payment = await ordersRepo.findPaymentByOrder(orderId);
  if (!payment) throw new AppError("Este pedido no tiene pago", 404);
  return { order, payment };
};

const EXPIRED_MESSAGE = "Esta reserva ha caducado y ya no se puede pagar. Vuelve a añadir las entradas al carrito";

// Las llamadas a Stripe: si falla la conexión o Stripe responde con error → 502 (el pedido no cambia)
const callStripe = async (call) => {
  try {
    return await call();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === "idempotency_key_in_use") throw new AppError("El pago ya se está preparando. Espera un momento", 409);
    console.error("Error de Stripe:", error.message);
    throw new AppError("No se ha podido conectar con la pasarela de pago. Inténtalo de nuevo", 502);
  }
};

// POST /api/payments/:orderId/intent
const createIntent = async (user, orderId) => {
  const { order, payment } = await findOwnOrder(user, orderId);
  if (payment.status === "paid") return { status: "paid", clientSecret: null };
  if (order.status !== "pending" || payment.status !== "pending") throw new AppError(EXPIRED_MESSAGE, 409);
  const bookings = await ordersRepo.findBookingsByOrder(orderId);
  if (bookings.some((booking) => booking.status !== "pending_payment" || new Date(booking.expiresAt) <= new Date())) {
    throw new AppError(EXPIRED_MESSAGE, 409);
  }
  // Pedido gratis: no hay nada que cobrar (Stripe no admite 0 €). Se confirma directamente con /confirm
  if (toCents(order.amount) === 0) return { status: "free", clientSecret: null };

  // Ya tenía su PaymentIntent (doble click, refresh, reintento...): se reutiliza, nunca se crea otro
  if (payment.stripePaymentIntentId) {
    const intent = await callStripe(() => stripe().paymentIntents.retrieve(payment.stripePaymentIntentId));
    if (intent.status === "canceled") throw new AppError(EXPIRED_MESSAGE, 409);
    return { status: intent.status, clientSecret: intent.client_secret };
  }

  // Primera vez: el importe es el total ya calculado en el checkout. Con la misma idempotency key, aunque lleguen
  // dos peticiones a la vez, Stripe devuelve el mismo PaymentIntent
  const idempotencyKey = `planvlc-order-${orderId}`;
  const intent = await callStripe(() =>
    stripe().paymentIntents.create(
      {
        amount: toCents(order.amount),
        currency: order.currency.toLowerCase(),
        payment_method_types: ["card"],
        metadata: { orderId: String(order._id), paymentId: String(payment._id), userId: String(order.userId) },
      },
      { idempotencyKey }
    )
  );
  // Se guarda en el pago (solo si sigue pendiente y sin otro intent)
  if (!(await ordersRepo.attachPaymentIntent(payment._id, intent.id, idempotencyKey))) {
    throw new AppError(EXPIRED_MESSAGE, 409);
  }
  return { status: intent.status, clientSecret: intent.client_secret };
};

// Con el PaymentIntent ya consultado en Stripe: si está cobrado y cuadra con el pago, confirmPayment (idempotente y
// en una transacción). Preparado para el webhook de Stripe (payment_intent.succeeded), que podrá llamarlo igual
export const settleIntent = async (payment, intent) => {
  if (intent.id !== payment.stripePaymentIntentId || intent.metadata?.orderId !== String(payment.orderId)) {
    throw new AppError("El pago no corresponde a este pedido", 400);
  }
  if (intent.status === "processing") throw new AppError("El banco todavía está procesando el pago. Vuelve a intentarlo en unos segundos", 409);
  if (intent.status !== "succeeded") throw new AppError("El pago no se ha completado. Puedes volver a intentarlo", 402);
  if (intent.amount_received !== toCents(payment.amount) || intent.currency !== payment.currency.toLowerCase()) {
    throw new AppError("El importe cobrado no coincide con el del pedido", 409);
  }
  try {
    return await confirmPayment(payment._id);
  } catch (error) {
    // Stripe ha cobrado pero la reserva ya no vale (caducó a la vez que se pagaba): se devuelve el dinero
    // (si es otro error, p. ej. mucha gente a la vez, no se devuelve nada: se puede reintentar /confirm)
    const current = await ordersRepo.findPaymentById(payment._id);
    const bookings = await ordersRepo.findBookingsByOrder(payment.orderId);
    const expired = current?.status === "failed" || bookings.some((booking) => new Date(booking.expiresAt) <= new Date());
    if (current?.status === "paid" || !expired) throw error;
    await callStripe(() => stripe().refunds.create({ payment_intent: intent.id }, { idempotencyKey: `planvlc-refund-${intent.id}` }));
    throw new AppError("Tu reserva caducó antes de completar el pago. Te hemos devuelto el dinero", 409);
  }
};

// POST /api/payments/:orderId/confirm
const confirm = async (user, orderId) => {
  const { order, payment } = await findOwnOrder(user, orderId);
  let result;
  if (payment.status === "paid") {
    result = { alreadyPaid: true }; // repetido (doble click, refresh...): ya estaba, no se hace nada
  } else if (toCents(order.amount) === 0 && !payment.stripePaymentIntentId) {
    result = await confirmPayment(payment._id); // gratis: sin Stripe
  } else {
    if (!payment.stripePaymentIntentId) throw new AppError("Antes de confirmar hay que iniciar el pago", 409);
    const intent = await callStripe(() => stripe().paymentIntents.retrieve(payment.stripePaymentIntentId));
    result = await settleIntent(payment, intent);
  }
  return { alreadyPaid: result.alreadyPaid, order: await getOrder(orderId) };
};

// Al caducar pedidos: se cancelan sus PaymentIntents para que ya no se puedan cobrar. Si alguno ya se había
// cobrado (p. ej. pagó y cerró la página antes de confirmar), Stripe no deja cancelarlo: se le devuelve el dinero
export const cancelIntents = async (orderIds) => {
  for (const payment of await ordersRepo.findPaymentsByOrders(orderIds)) {
    if (!payment.stripePaymentIntentId || payment.status !== "failed") continue;
    try {
      await stripe().paymentIntents.cancel(payment.stripePaymentIntentId, {}, { idempotencyKey: `planvlc-cancel-${payment.stripePaymentIntentId}` });
    } catch (error) {
      try {
        const intent = await stripe().paymentIntents.retrieve(payment.stripePaymentIntentId);
        if (intent.status === "succeeded") {
          await stripe().refunds.create({ payment_intent: intent.id }, { idempotencyKey: `planvlc-refund-${intent.id}` });
          console.log(`💸 Pedido ${payment.orderId} caducado con el pago cobrado: dinero devuelto`);
        } else {
          console.error(`No se pudo cancelar el PaymentIntent ${payment.stripePaymentIntentId}:`, error.message);
        }
      } catch (retryError) {
        console.error(`No se pudo cancelar ni devolver el PaymentIntent ${payment.stripePaymentIntentId}:`, retryError.message);
      }
    }
  }
};

export default { createIntent, confirm };
