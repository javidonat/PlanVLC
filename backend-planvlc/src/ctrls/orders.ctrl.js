import ordersService from "../services/orders.service.js";

// POST /api/checkout → 201 con el pedido creado (con sus líneas, su pago y sus reservas)
const postCheckout = async (req, res, next) => {
  try {
    const data = await ordersService.checkout(req.user);
    res.status(201).json({ ok: true, message: "¡Compra realizada!", data });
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

export default { postCheckout, getMyOrders, getAllOrders };
