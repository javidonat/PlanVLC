import { Router } from "express";
import paymentsCtrl from "../ctrls/payments.ctrl.js";
import validate from "../middleware/validate.js";
import authenticate from "../middleware/authentication.js";
import { authorizeRoles } from "../middleware/authorization.js";
import idempotency from "../middleware/idempotency.js";
import { CLIENT_ROLE } from "../models/constants.js";
import { paymentParamsSchema } from "../schemas/orders.schema.js";

const router = Router();

// Pago con Stripe (solo usuarios con rol "user", y solo de sus propios pedidos pendientes)
// POST /api/payments/:orderId/intent  → crea o reutiliza el PaymentIntent del pedido y devuelve su client_secret
// POST /api/payments/:orderId/confirm → consulta Stripe y, si está cobrado, confirma el pedido. Idempotency-Key obligatoria
router.use(authenticate, authorizeRoles(CLIENT_ROLE));
router.post("/:orderId/intent", validate({ params: paymentParamsSchema }), paymentsCtrl.postIntent);
router.post("/:orderId/confirm", validate({ params: paymentParamsSchema }), idempotency, paymentsCtrl.postConfirm);

export default router;
