import crypto from "node:crypto";
import { Booking, Order, OrderItem, Payment, Session } from "../models/index.js";

// Consultas de pedidos (orders, order_items, payments, bookings). Las del checkout reciben la session
// de la transacción: o se guarda todo o nada (ver services/orders.service.js)

// ---------- Plazas de la sesión (departure) ----------
// MongoDB no tiene SERIALIZABLE ni SELECT ... FOR UPDATE: las plazas NUNCA se comprueban con find() → validar → save().
// Cada cambio es UNA operación atómica (updateOne) que lleva la comprobación en el filtro: si no se cumple, no
// modifica nada (modifiedCount 0) y nadie más puede colarse entre la comprobación y la escritura.
// Plazas libres = capacity - bookedParticipants - reservedParticipants (capacity null = sin límite) y, además,
// nunca más que stock (lo que ve la tienda; null = sin límite), que se mueve en la misma operación
const num = (field) => ({ $ifNull: [`$${field}`, 0] });
const freeSeats = { $subtract: ["$capacity", { $add: [num("bookedParticipants"), num("reservedParticipants")] }] };
// stock ± n, salvo si es null (sin límite)
const moveStock = (delta) => ({ $cond: [{ $eq: [{ $ifNull: ["$stock", null] }, null] }, null, { $add: ["$stock", delta] }] });

// Checkout: aparta (reserva temporalmente) las plazas si la sesión se puede comprar y quedan bastantes.
// reservedParticipants += n y stock -= n. Devuelve false si no (sin plazas, ya empezada, despublicada...)
const reserveSeats = async (sessionId, quantity, session) => {
  const { modifiedCount } = await Session.updateOne(
    {
      _id: sessionId,
      status: "published",
      isActive: true,
      deletedAt: null,
      startDateTime: { $gt: new Date() },
      $and: [
        { $or: [{ capacity: null }, { $expr: { $gte: [freeSeats, quantity] } }] },
        { $or: [{ stock: null }, { stock: { $gte: quantity } }] },
      ],
    },
    [{ $set: { reservedParticipants: { $add: [num("reservedParticipants"), quantity] }, stock: moveStock(-quantity) } }],
    { session }
  );
  return modifiedCount === 1;
};

// Pago confirmado: las plazas apartadas pasan a vendidas (bookedParticipants += n, reservedParticipants -= n).
// Si con esto se llena el aforo, la sesión pasa a "full". Solo si de verdad estaban apartadas
const confirmSeats = async (sessionId, quantity, session) => {
  const booked = { $add: [num("bookedParticipants"), quantity] };
  const { modifiedCount } = await Session.updateOne(
    { _id: sessionId, reservedParticipants: { $gte: quantity } },
    [{
      $set: {
        bookedParticipants: booked,
        reservedParticipants: { $subtract: [num("reservedParticipants"), quantity] },
        status: { $cond: [{ $and: [{ $ne: [{ $ifNull: ["$capacity", null] }, null] }, { $gte: [booked, "$capacity"] }] }, "full", "$status"] },
      },
    }],
    { session }
  );
  return modifiedCount === 1;
};

// Reserva caducada: se liberan las plazas apartadas (reservedParticipants -= n y stock += n)
const releaseSeats = async (sessionId, quantity, session) => {
  const { modifiedCount } = await Session.updateOne(
    { _id: sessionId, reservedParticipants: { $gte: quantity } },
    [{ $set: { reservedParticipants: { $subtract: [num("reservedParticipants"), quantity] }, stock: moveStock(quantity) } }],
    { session }
  );
  return modifiedCount === 1;
};

// create con session necesita un array: se devuelve el documento creado
const createOrder = async (data, session) => (await Order.create([data], { session }))[0];
const createOrderItems = (items, session) => OrderItem.insertMany(items, { session });
const createPayment = async (data, session) => (await Payment.create([data], { session }))[0];
const createBookings = (bookings, session) => Booking.insertMany(bookings, { session });

// Cambios de estado atómicos: solo si siguen en el estado esperado (from). Así un pago y una expiración
// a la vez nunca hacen los dos su trabajo: el que llega segundo no modifica nada
const updateOrderStatus = async (orderId, from, to, session) =>
  (await Order.updateOne({ _id: orderId, status: from }, { $set: { status: to } }, { session })).modifiedCount === 1;

// Pago pendiente → pagado o fallido. Devuelve el pago actualizado, o null si ya no estaba pendiente
const settlePayment = (paymentId, status, session) =>
  Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending" },
    { $set: { status, settledAt: new Date() } },
    { new: true, session }
  ).lean();

// Guarda el PaymentIntent de Stripe en el pago, solo si sigue pendiente y no tenía otro (un único intent por pedido).
// Devuelve el pago actualizado, o null si no se ha podido
const attachPaymentIntent = (paymentId, stripePaymentIntentId, idempotencyKey) =>
  Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending", stripePaymentIntentId: { $in: [null, stripePaymentIntentId] } },
    { $set: { stripePaymentIntentId, idempotencyKey, method: "card" } },
    { new: true }
  ).lean();

// Pagos de esos pedidos (al caducar, para cancelar en Stripe sus PaymentIntents)
const findPaymentsByOrders = (orderIds) => Payment.find({ orderId: { $in: orderIds } }).lean();

const findPaymentById = (paymentId, session = null) => Payment.findById(paymentId).session(session).lean();
const findPaymentByOrder = (orderId, session = null) => Payment.findOne({ orderId }).session(session).lean();
const findOrderById = (orderId, session = null) => Order.findById(orderId).session(session).lean();
const findBookingsByOrder = (orderId, session = null) => Booking.find({ orderId }).session(session).lean();

// Reservas pendientes de pago del pedido → confirmadas, solo si no han caducado. Devuelve cuántas
const confirmBookings = async (orderId, session) =>
  (await Booking.updateMany(
    { orderId, status: "pending_payment", expiresAt: { $gt: new Date() } },
    { $set: { status: "confirmed" } },
    { session }
  )).modifiedCount;

// Reservas pendientes de pago del pedido → caducadas. Devuelve cuántas
const expireBookings = async (orderId, session) =>
  (await Booking.updateMany({ orderId, status: "pending_payment" }, { $set: { status: "expired" } }, { session })).modifiedCount;

// Pedidos con reservas pendientes de pago ya caducadas (para el proceso de expiración)
const findExpiredOrderIds = async (limit = 50) =>
  (await Booking.distinct("orderId", { status: "pending_payment", expiresAt: { $lte: new Date() } })).slice(0, limit);

// Código de la entrada, ej. "PVLC-3F9A1C2B" (el índice único evita repetidos)
const bookingCode = () => `PVLC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

// ---------- Lectura ----------

const USER_POPULATE = { path: "userId", select: "name email" };

// Pedidos (los más nuevos primero) con una página opcional. userId: solo los de ese usuario; orderId: solo ese
const findOrders = async ({ orderId, userId, status, page, limit }) => {
  const filter = {};
  if (orderId) filter._id = orderId;
  if (userId) filter.userId = userId;
  if (status) filter.status = status;
  const query = Order.find(filter).populate(USER_POPULATE).sort({ createdAt: -1, _id: -1 }).lean();
  if (!page) return { items: await query, total: null };
  const [items, total] = await Promise.all([query.skip((page - 1) * limit).limit(limit), Order.countDocuments(filter)]);
  return { items, total };
};

// Líneas, pagos y reservas de varios pedidos (para montar el detalle de cada uno)
const findOrderDetails = async (orderIds) => {
  const [items, payments, bookings] = await Promise.all([
    OrderItem.find({ orderId: { $in: orderIds } }).populate({ path: "planId", select: "slug" }).sort({ createdAt: 1 }).lean(),
    Payment.find({ orderId: { $in: orderIds } }).lean(),
    Booking.find({ orderId: { $in: orderIds } }).sort({ createdAt: 1 }).lean(),
  ]);
  return { items, payments, bookings };
};

// Reservas (admin): las más nuevas primero, con el usuario, el plan y la fecha
const findBookings = async ({ status, page, limit }) => {
  const filter = status ? { status } : {};
  const query = Booking.find(filter)
    .populate(USER_POPULATE)
    .populate({ path: "planId", select: "title slug" })
    .populate({ path: "sessionId", select: "startDateTime" })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  if (!page) return { items: await query, total: null };
  const [items, total] = await Promise.all([query.skip((page - 1) * limit).limit(limit), Booking.countDocuments(filter)]);
  return { items, total };
};

export default {
  reserveSeats, confirmSeats, releaseSeats,
  createOrder, createOrderItems, createPayment, createBookings, bookingCode,
  updateOrderStatus, settlePayment, attachPaymentIntent, findPaymentsByOrders, findPaymentById, findPaymentByOrder, findOrderById, findBookingsByOrder,
  confirmBookings, expireBookings, findExpiredOrderIds,
  findOrders, findOrderDetails, findBookings,
};
