import { Router } from "express";
import ordersCtrl from "../ctrls/orders.ctrl.js";
import validate from "../middleware/validate.js";
import authenticate from "../middleware/authentication.js";
import { isAdmin } from "../middleware/authorization.js";
import { listOrdersQuerySchema } from "../schemas/orders.schema.js";

const router = Router();

// Cada pedido viene con items (líneas), payment y bookings (entradas)
// GET /api/orders/me  → con sesión: tus pedidos, los más nuevos primero ("Mis compras"). Opcional: page y limit
// GET /api/orders     → solo admin: todos los pedidos con el usuario (gestión de pedidos). Opcional: status, page y limit
// El pago va en /api/payments (Stripe)

router.get("/me", authenticate, validate({ query: listOrdersQuerySchema }), ordersCtrl.getMyOrders);
router.get("/", authenticate, isAdmin, validate({ query: listOrdersQuerySchema }), ordersCtrl.getAllOrders);

export default router;
