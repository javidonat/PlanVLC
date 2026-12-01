import mongoose from "mongoose";
import { PAYMENT_STATUSES } from "./constants.js";

const { Schema } = mongoose;

// Pago de un pedido. De momento es simulado (method: "simulated"): se da por cobrado en el checkout.
// Cuando haya pasarela de pago, aquí irá su id de operación y el estado que devuelva
const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true }, // un pago por pedido
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, min: 0, required: true },
    currency: { type: String, default: "EUR" },
    method: { type: String, default: "simulated" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
  },
  { timestamps: true }
);

export default mongoose.model("Payment", paymentSchema);
