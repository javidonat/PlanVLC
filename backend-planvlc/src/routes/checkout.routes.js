import { Router } from "express";
import ordersCtrl from "../ctrls/orders.ctrl.js";
import authenticate from "../middleware/authentication.js";
import idempotency from "../middleware/idempotency.js";

const router = Router();

// POST /api/checkout → convierte el carrito en un pedido: Order + OrderItems + Payment + Bookings (en una transacción).
// Con sesión y con cabecera Idempotency-Key (si se repite, no se compra dos veces)
router.post("/", authenticate, idempotency, ordersCtrl.postCheckout);

export default router;
