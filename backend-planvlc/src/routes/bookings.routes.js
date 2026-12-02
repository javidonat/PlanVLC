import { Router } from "express";
import ordersCtrl from "../ctrls/orders.ctrl.js";
import validate from "../middleware/validate.js";
import authenticate from "../middleware/authentication.js";
import { isAdmin } from "../middleware/authorization.js";
import { listBookingsQuerySchema } from "../schemas/orders.schema.js";

const router = Router();

// GET /api/bookings → solo admin: todas las reservas (entradas), las más nuevas primero, con el usuario,
//                     el plan y la fecha. Opcional: status (pending_payment, confirmed, expired, cancelled), page y limit
router.get("/", authenticate, isAdmin, validate({ query: listBookingsQuerySchema }), ordersCtrl.getAllBookings);

export default router;
