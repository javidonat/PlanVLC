import mongoose from "mongoose";
import { PAYMENT_STATUSES } from "./constants.js";

const { Schema } = mongoose;

// Pago de un pedido. Nace "pending" en el checkout y se cobra con Stripe (PaymentIntents, services/payments.service.js):
// POST /api/payments/:orderId/intent crea (o reutiliza) un único PaymentIntent y POST /api/payments/:orderId/confirm
// lo consulta en Stripe y, si está cobrado, ejecuta la confirmación de siempre (orders.service.js → confirmPayment).
// Si la reserva caduca sin pagar → "failed"
const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, unique: true }, // un pago por pedido
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, min: 0, required: true },
    currency: { type: String, default: "EUR" },
    method: { type: String, default: "simulated" },
    status: { type: String, enum: PAYMENT_STATUSES, default: "pending" },
    settledAt: { type: Date, default: null }, // cuándo se cobró o falló
    stripePaymentIntentId: { type: String, default: null }, // el PaymentIntent de Stripe (uno por pedido)
    idempotencyKey: { type: String, default: null }, // la clave con la que se creó en Stripe (si se repite, Stripe devuelve el mismo)
  },
  { timestamps: true }
);

// Un PaymentIntent no puede ser de dos pagos
paymentSchema.index({ stripePaymentIntentId: 1 }, { unique: true, partialFilterExpression: { stripePaymentIntentId: { $type: "string" } } });

export default mongoose.model("Payment", paymentSchema);
