import mongoose from "mongoose";
import { BOOKING_STATUSES } from "./constants.js";

const { Schema } = mongoose;

// Reserva (las entradas): una por cada línea del pedido, con su código para presentar en el plan
const bookingSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    orderItemId: { type: Schema.Types.ObjectId, ref: "OrderItem", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    planId: { type: Schema.Types.ObjectId, ref: "Plan", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "Session", required: true },
    code: { type: String, required: true, unique: true }, // código de la entrada, ej. "PVLC-3F9A1C2B"
    quantity: { type: Number, min: 1, required: true }, // número de entradas
    amount: { type: Number, min: 0, required: true }, // lo pagado por ellas
    status: { type: String, enum: BOOKING_STATUSES, default: "confirmed" },
  },
  { timestamps: true }
);

bookingSchema.index({ orderId: 1 });
bookingSchema.index({ sessionId: 1 }); // asistentes de una sesión

export default mongoose.model("Booking", bookingSchema);
