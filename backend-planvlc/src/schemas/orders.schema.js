import { z } from "zod";
import { listShape, queryEnum } from "./list.schema.js";
import { ORDER_STATUSES } from "../models/constants.js";

// GET /api/orders/me?page=&limit= y GET /api/orders?status=&page=&limit= (admin)
export const listOrdersQuerySchema = z.object({
  status: queryEnum(ORDER_STATUSES, "El estado"),
  page: listShape.page,
  limit: listShape.limit,
});
