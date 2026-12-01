import mongoose from "mongoose";
import { ORDER_STATUSES } from "./constants.js";

const { Schema } = mongoose;

// Pedido: lo que el usuario ha comprado en un checkout (POST /api/checkout).
// Relaciones: User 1 → N Order; Order 1 → N OrderItem, 1 → 1 Payment, 1 → N Booking
const orderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: [true, "El usuario es obligatorio"] },
    amount: { type: Number, min: 0, required: true }, // total del pedido (suma de los subtotales)
    currency: { type: String, default: "EUR" },
    status: { type: String, enum: ORDER_STATUSES, default: "pending" },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 }); // "Mis compras"
orderSchema.index({ createdAt: -1 }); // gestión de pedidos (admin)

export default mongoose.model("Order", orderSchema);
