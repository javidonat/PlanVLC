import crypto from "node:crypto";
import { Booking, Order, OrderItem, Payment, Session } from "../models/index.js";

// Consultas de pedidos (orders, order_items, payments, bookings). Las del checkout reciben la session
// de la transacción: o se guarda todo o nada (ver services/orders.service.js)

// Descuenta las plazas de una sesión solo si quedan suficientes (una sola operación atómica: no se vende de más).
// Sesiones sin límite (stock null) no se tocan. Devuelve false si ya no quedan bastantes
const decrementStock = async (sessionId, quantity, session) => {
  const limited = await Session.exists({ _id: sessionId, stock: { $ne: null } }).session(session);
  if (!limited) return true;
  const { modifiedCount } = await Session.updateOne(
    { _id: sessionId, stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { session }
  );
  return modifiedCount === 1;
};

// create con session necesita un array: se devuelve el documento creado
const createOrder = async (data, session) => (await Order.create([data], { session }))[0];
const createOrderItems = (items, session) => OrderItem.insertMany(items, { session });
const createPayment = async (data, session) => (await Payment.create([data], { session }))[0];
const createBookings = (bookings, session) => Booking.insertMany(bookings, { session });
const updateOrderStatus = (orderId, status, session) => Order.updateOne({ _id: orderId }, { $set: { status } }, { session });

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

export default {
  decrementStock, createOrder, createOrderItems, createPayment, createBookings, updateOrderStatus, bookingCode,
  findOrders, findOrderDetails,
};
