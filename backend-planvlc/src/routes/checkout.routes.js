import { Router } from "express";
import ordersCtrl from "../ctrls/orders.ctrl.js";
import authenticate from "../middleware/authentication.js";
import idempotency from "../middleware/idempotency.js";
import { authorizeRoles } from "../middleware/authorization.js";
import { CLIENT_ROLE } from "../models/constants.js";

const router = Router();

// POST /api/checkout → convierte el carrito en un pedido: Order + OrderItems + Payment + Bookings (en una transacción).
// Solo rol "user" (el admin no compra) y con cabecera Idempotency-Key (si se repite, no se compra dos veces)
router.post("/", authenticate, authorizeRoles(CLIENT_ROLE), idempotency, ordersCtrl.postCheckout);

export default router;
