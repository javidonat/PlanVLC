import mongoose from "mongoose";
import { PAYMENT_STATUSES } from "./constants.js";

const { Schema } = mongoose;

// Pago de un pedido. Nace "pending" en el checkout; lo confirma POST /api/orders/:id/pay (de momento simulado,
// method: "simulated") o, más adelante, el webhook de Stripe. Si la reserva caduca sin pagar → "failed"
const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true }, // un pago por pedido
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, min: 0, required: true },
    currency: { type: String, default: "EUR" },
    method: { type: String, default: "simulated" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
    settledAt: { type: Date, default: null }, // cuándo se cobró o falló
  },
  { timestamps: true }
);

export default mongoose.model("Payment", paymentSchema);
