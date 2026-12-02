import { Router } from "express";
import ordersCtrl from "../ctrls/orders.ctrl.js";
import validate from "../middleware/validate.js";
import authenticate from "../middleware/authentication.js";
import { isAdmin } from "../middleware/authorization.js";
import idempotency from "../middleware/idempotency.js";
import { listOrdersQuerySchema, orderParamsSchema } from "../schemas/orders.schema.js";

const router = Router();

// Cada pedido viene con items (líneas), payment y bookings (entradas)
// GET /api/orders/me  → con sesión: tus pedidos, los más nuevos primero ("Mis compras"). Opcional: page y limit
// GET /api/orders     → solo admin: todos los pedidos con el usuario (gestión de pedidos). Opcional: status, page y limit
// POST /api/orders/:id/pay → con sesión, solo tu pedido: pago simulado (confirma las reservas). Idempotency-Key obligatoria

router.get("/me", authenticate, validate({ query: listOrdersQuerySchema }), ordersCtrl.getMyOrders);
router.get("/", authenticate, isAdmin, validate({ query: listOrdersQuerySchema }), ordersCtrl.getAllOrders);
router.post("/:id/pay", authenticate, validate({ params: orderParamsSchema }), idempotency, ordersCtrl.postPay);

export default router;
