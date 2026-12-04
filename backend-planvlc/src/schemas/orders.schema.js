import { z } from "zod";
import { listShape, queryEnum } from "./list.schema.js";
import { BOOKING_STATUSES, ORDER_STATUSES } from "../models/constants.js";

// GET /api/orders/me?page=&limit= y GET /api/orders?status=&page=&limit= (admin)
export const listOrdersQuerySchema = z.object({
  status: queryEnum(ORDER_STATUSES, "El estado"),
  page: listShape.page,
  limit: listShape.limit,
});

// POST /api/payments/:orderId/intent y /confirm
export const paymentParamsSchema = z.object({
  orderId: z.string().regex(/^[a-f\d]{24}$/i, "El pedido no es válido"),
});

// GET /api/bookings?status=&page=&limit= (admin)
export const listBookingsQuerySchema = z.object({
  status: queryEnum(BOOKING_STATUSES, "El estado"),
  page: listShape.page,
  limit: listShape.limit,
});
