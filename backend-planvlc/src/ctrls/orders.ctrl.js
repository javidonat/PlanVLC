import ordersService, { EXPIRATION_MINUTES } from "../services/orders.service.js";

// POST /api/checkout → 201 con el pedido creado (pendiente de pago, con sus líneas, su pago y sus reservas)
const postCheckout = async (req, res, next) => {
  try {
    const data = await ordersService.checkout(req.user);
    res.status(201).json({ ok: true, message: `Plazas reservadas: tienes ${EXPIRATION_MINUTES} minutos para pagar`, data });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders/me
const getMyOrders = async (req, res, next) => {
  try {
    const { items, ...pagination } = await ordersService.getMyOrders(req.user, req.query);
    res.status(200).json({ ok: true, total: items.length, ...pagination, data: items });
  } catch (error) {
    next(error);
  }
};

// GET /api/orders (admin)
const getAllOrders = async (req, res, next) => {
  try {
    const { items, ...pagination } = await ordersService.getAllOrders(req.query);
    res.status(200).json({ ok: true, total: items.length, ...pagination, data: items });
  } catch (error) {
    next(error);
  }
};

// POST /api/orders/:id/pay → pago simulado. Si ya estaba pagado, 200 sin volver a cobrar
const postPay = async (req, res, next) => {
  try {
    const { alreadyPaid, order } = await ordersService.payOrder(req.user, req.params.id);
    res.status(200).json({ ok: true, message: alreadyPaid ? "Este pedido ya estaba pagado" : "¡Pago realizado! Tus entradas están confirmadas", data: order });
  } catch (error) {
    next(error);
  }
};

// GET /api/bookings (admin)
const getAllBookings = async (req, res, next) => {
  try {
    const { items, ...pagination } = await ordersService.getAllBookings(req.query);
    res.status(200).json({ ok: true, total: items.length, ...pagination, data: items });
  } catch (error) {
    next(error);
  }
};

export default { postCheckout, postPay, getMyOrders, getAllOrders, getAllBookings };
