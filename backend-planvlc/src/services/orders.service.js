import cartRepo from "../repos/cart.repo.js";
import ordersRepo from "../repos/orders.repo.js";
import { withTransaction } from "../repos/utils/transaction.util.js";
import { itemIssue } from "./cart.service.js";
import AppError from "./utils/AppError.js";
import { listLimit, toList } from "./utils/list.util.js";

// Checkout y pedidos. El checkout convierte el carrito en 4 tablas: orders, order_items, payments y bookings.
// Todo va en UNA transacción (bloqueando el carrito, como en services/cart.service.js): si falla cualquier
// paso (sin plazas, pago rechazado...), MongoDB deshace todo y el carrito queda como estaba

const round2 = (value) => Math.round(value * 100) / 100;

// POST /api/checkout
const checkout = async (user) => {
  const orderId = await withTransaction(async (transaction) => {
    // 1. Validar: carrito del usuario (bloqueado), con líneas y todas se pueden comprar
    const cart = await cartRepo.lockCart(user.id, transaction, false);
    const lines = cart ? await cartRepo.findItems(cart._id, transaction) : [];
    if (!lines.length) throw new AppError("Tu carrito está vacío", 400);
    for (const line of lines) {
      const issue = itemIssue(line);
      if (issue) throw new AppError(`${line.planId?.title ?? "Un plan"}: ${issue}. Revisa tu carrito`, 409);
    }

    // 2. Descontar las plazas de cada sesión (variante). Si otra compra se las ha llevado → 409 y se deshace todo
    for (const line of lines) {
      if (!(await ordersRepo.decrementStock(line.sessionId._id, line.quantity, transaction))) {
        throw new AppError(`${line.planId.title}: ya no quedan plazas suficientes para esa fecha`, 409);
      }
    }

    // 3. Order (pendiente) y sus OrderItems con el precio de ahora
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

    // 4. Payment (simulado: se da por cobrado) → el pedido pasa a pagado
    await ordersRepo.createPayment({ orderId: order._id, userId: user.id, amount, currency: "EUR", status: "paid" }, transaction);
    await ordersRepo.updateOrderStatus(order._id, "paid", transaction);

    // 5. Bookings: las entradas, una reserva por línea con su código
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
      })),
      transaction
    );

    // 6. Vaciar el carrito
    await cartRepo.clearItems(cart._id, transaction);
    return order._id;
  });

  const { items } = await withDetails(await ordersRepo.findOrders({ orderId }));
  return items[0];
};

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

export default { checkout, getMyOrders, getAllOrders };
