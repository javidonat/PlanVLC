import cartRepo from "../repos/cart.repo.js";
import ordersRepo from "../repos/orders.repo.js";
import { withTransaction } from "../repos/utils/transaction.util.js";
import { itemIssue } from "./cart.service.js";
import AppError from "./utils/AppError.js";
import { listLimit, toList } from "./utils/list.util.js";

// Checkout, pago y expiración. El checkout parte SIEMPRE del carrito y lo convierte en 4 tablas:
// orders, order_items, payments y bookings. Hay tres flujos y cada uno va en UNA transacción
// (repos/utils/transaction.util.js: si falla cualquier paso, MongoDB deshace todo):
//
//   1. Checkout (POST /api/checkout): aparta las plazas (reservedParticipants += n) y deja todo pendiente:
//      booking "pending_payment" (caduca en 15 min), order "pending", payment "pending". El carrito se vacía.
//   2. Pago (POST /api/orders/:id/pay, y en el futuro el webhook de Stripe → confirmPayment):
//      payment "paid", order "paid", plazas apartadas → vendidas (bookedParticipants += n,
//      reservedParticipants -= n; si se llena, la sesión pasa a "full") y booking "confirmed".
//   3. Expiración (cada minuto, services/expiration.job.js): reservas sin pagar pasados los 15 min →
//      booking "expired", order "cancelled", payment "failed" y se liberan las plazas (reservedParticipants -= n).
//
// Las plazas nunca se comprueban con find() → validar → save(): cada cambio es una operación atómica
// con la condición en el filtro (repos/orders.repo.js). Los cambios de estado también son condicionados
// (pending → paid solo si sigue pending), así un pago y una expiración a la vez no pueden pisarse

// Minutos que se guardan las plazas sin pagar (.env BOOKING_EXPIRATION_MINUTES, por defecto 15)
export const EXPIRATION_MINUTES = Number(process.env.BOOKING_EXPIRATION_MINUTES) || 15;

const round2 = (value) => Math.round(value * 100) / 100;

// POST /api/checkout
const checkout = async (user) => {
  const orderId = await withTransaction(async (transaction) => {
    // 1. Validar: carrito del usuario (bloqueado), con líneas y todas se pueden comprar
    //    (que el usuario esté activo ya lo comprueba authenticate)
    const cart = await cartRepo.lockCart(user.id, transaction, false);
    const lines = cart ? await cartRepo.findItems(cart._id, transaction) : [];
    if (!lines.length) throw new AppError("Tu carrito está vacío", 400);
    for (const line of lines) {
      const issue = itemIssue(line);
      if (issue) throw new AppError(`${line.planId?.title ?? "Un plan"}: ${issue}. Revisa tu carrito`, 409);
    }

    // 2 y 3. Comprobar disponibilidad y apartar las plazas de cada sesión en la misma operación atómica.
    //        Si otra compra se las ha llevado → 409 y se deshace todo
    for (const line of lines) {
      if (!(await ordersRepo.reserveSeats(line.sessionId._id, line.quantity, transaction))) {
        throw new AppError(`${line.planId.title}: ya no quedan plazas suficientes para esa fecha`, 409);
      }
    }

    // 4 a 7. Order (pending), OrderItems con el precio de ahora, Payment (pending) y Bookings (pending_payment)
    const orderLines = lines.map((line) => ({
      planId: line.planId._id,
      sessionId: line.sessionId._id,
      title: line.planId.title,
      startDateTime: line.sessionId.startDateTime,
      price: line.sessionId.price,
      quantity: line.quantity,
      subtotal: round2(line.sessionId.price * line.quantity),
    }));
    const amount = round2(orderLines.reduce((total, line) => total + line.subtotal, 0));
    const order = await ordersRepo.createOrder({ userId: user.id, amount, currency: "EUR", status: "pending" }, transaction);
    const items = await ordersRepo.createOrderItems(
      orderLines.map((line) => ({ ...line, orderId: order._id, userId: user.id })),
      transaction
    );
    await ordersRepo.createPayment({ orderId: order._id, userId: user.id, amount, currency: "EUR", status: "pending" }, transaction);
    const expiresAt = new Date(Date.now() + EXPIRATION_MINUTES * 60 * 1000);
    await ordersRepo.createBookings(
      items.map((item) => ({
        orderId: order._id,
        orderItemId: item._id,
        userId: user.id,
        planId: item.planId,
        sessionId: item.sessionId,
        code: ordersRepo.bookingCode(),
        quantity: item.quantity,
        amount: item.subtotal,
        status: "pending_payment",
        expiresAt,
      })),
      transaction
    );

    // El carrito ya está convertido en pedido: se vacía
    await cartRepo.clearItems(cart._id, transaction);
    return order._id;
  });
  return getOrder(orderId);
};

// Confirmación del pago. La usará también el webhook de Stripe (con el pago de la pasarela).
// Idempotente: si el pago ya estaba cobrado no vuelve a hacer nada (no suma las plazas dos veces)
// y devuelve alreadyPaid: true. Todo en una transacción
export const confirmPayment = async (paymentId) =>
  withTransaction(async (transaction) => {
    // 1 y 2. Idempotencia + payment → paid en una sola operación: solo si sigue "pending"
    const payment = await ordersRepo.settlePayment(paymentId, "paid", transaction);
    if (!payment) {
      const current = await ordersRepo.findPaymentById(paymentId, transaction);
      if (!current) throw new AppError("Pago no encontrado", 404);
      if (current.status === "paid") return { orderId: current.orderId, alreadyPaid: true }; // repetido: ya estaba
      throw new AppError("Esta reserva ha caducado y ya no se puede pagar. Vuelve a añadir las entradas al carrito", 409);
    }

    // 3. order → paid
    if (!(await ordersRepo.updateOrderStatus(payment.orderId, "pending", "paid", transaction))) {
      throw new AppError("Este pedido ya no se puede pagar", 409);
    }

    // 7. booking → confirmed, solo si no han caducado (pasado el plazo → 409 y se deshace también el pago)
    const bookings = await ordersRepo.findBookingsByOrder(payment.orderId, transaction);
    const confirmed = await ordersRepo.confirmBookings(payment.orderId, transaction);
    if (confirmed !== bookings.length) {
      throw new AppError(`Tu reserva ha caducado (tenías ${EXPIRATION_MINUTES} minutos para pagar). Vuelve a añadir las entradas al carrito`, 409);
    }

    // 4, 5 y 6. Plazas apartadas → vendidas; si se llena el aforo, la sesión pasa a "full"
    for (const booking of bookings) {
      if (!(await ordersRepo.confirmSeats(booking.sessionId, booking.quantity, transaction))) {
        throw new AppError("No se han podido confirmar las plazas. Inténtalo de nuevo", 409);
      }
    }
    return { orderId: payment.orderId, alreadyPaid: false };
  });

// POST /api/orders/:id/pay → pago (simulado) del pedido. Solo su dueño
const payOrder = async (user, orderId) => {
  const order = await ordersRepo.findOrderById(orderId);
  if (!order || String(order.userId) !== String(user.id)) throw new AppError("Pedido no encontrado", 404);
  const payment = await ordersRepo.findPaymentByOrder(orderId);
  if (!payment) throw new AppError("Este pedido no tiene pago", 404);
  const { alreadyPaid } = await confirmPayment(payment._id);
  return { alreadyPaid, order: await getOrder(orderId) };
};

// Expiración de un pedido sin pagar: booking → expired, order → cancelled, payment → failed y se liberan
// las plazas apartadas. Si entretanto se ha pagado (o ya estaba caducado) no hace nada. true si lo ha caducado
export const expireOrder = async (orderId) =>
  withTransaction(async (transaction) => {
    const pending = (await ordersRepo.findBookingsByOrder(orderId, transaction)).filter((booking) => booking.status === "pending_payment");
    // 1. booking → expired (condicionado: solo las que siguen pendientes de pago)
    if (!(await ordersRepo.expireBookings(orderId, transaction))) return false;
    // 2. order → cancelled y 3. payment → failed
    await ordersRepo.updateOrderStatus(orderId, "pending", "cancelled", transaction);
    const payment = await ordersRepo.findPaymentByOrder(orderId, transaction);
    if (payment) await ordersRepo.settlePayment(payment._id, "failed", transaction);
    // 4. Liberar las plazas apartadas (vuelven a estar a la venta)
    for (const booking of pending) {
      await ordersRepo.releaseSeats(booking.sessionId, booking.quantity, transaction);
    }
    return true;
  });

// Caduca todos los pedidos con reservas sin pagar pasado el plazo. Devuelve cuántos
export const expirePendingOrders = async () => {
  let expired = 0;
  for (const orderId of await ordersRepo.findExpiredOrderIds()) {
    if (await expireOrder(orderId)) expired++;
  }
  return expired;
};

// Un pedido con sus líneas, su pago y sus reservas
const getOrder = async (orderId) => (await withDetails(await ordersRepo.findOrders({ orderId }))).items[0];

// Junta a cada pedido sus líneas, su pago y sus reservas
const withDetails = async (result) => {
  const ids = result.items.map((order) => order._id);
  const { items, payments, bookings } = await ordersRepo.findOrderDetails(ids);
  const byOrder = (list, orderId) => list.filter((entry) => String(entry.orderId) === String(orderId));
  return {
    ...result,
    items: result.items.map((order) => ({
      ...order,
      items: byOrder(items, order._id),
      payment: byOrder(payments, order._id)[0] ?? null,
      bookings: byOrder(bookings, order._id),
    })),
  };
};

// GET /api/orders/me → "Mis compras"
const getMyOrders = async (user, query) => {
  const limit = listLimit(query);
  const result = await withDetails(await ordersRepo.findOrders({ userId: user.id, page: query.page, limit }));
  return toList(result, query.page, limit);
};

// GET /api/orders → gestión de pedidos (admin)
const getAllOrders = async (query) => {
  const limit = listLimit(query);
  const result = await withDetails(await ordersRepo.findOrders({ status: query.status, page: query.page, limit }));
  return toList(result, query.page, limit);
};

// GET /api/bookings → listado de reservas (admin)
const getAllBookings = async (query) => {
  const limit = listLimit(query);
  return toList(await ordersRepo.findBookings({ status: query.status, page: query.page, limit }), query.page, limit);
};

export default { checkout, payOrder, getMyOrders, getAllOrders, getAllBookings };
