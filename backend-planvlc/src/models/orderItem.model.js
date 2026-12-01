import mongoose from "mongoose";

const { Schema } = mongoose;

// Línea de un pedido: una variante (sesión: fecha de un plan) y cuántas entradas.
// Guarda una copia del precio, el título y la fecha del momento de la compra: si luego cambian
// en el plan o en la sesión, el pedido sigue mostrando lo que se pagó
const orderItemSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    planId: { type: Schema.Types.ObjectId, ref: "Plan", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "Session", required: true }, // la variante
    title: { type: String, required: true }, // título del plan al comprar
    startDateTime: { type: Date, required: true }, // fecha de la sesión al comprar
    price: { type: Number, min: 0, required: true }, // precio por entrada al comprar
    quantity: { type: Number, min: 1, required: true },
    subtotal: { type: Number, min: 0, required: true }, // price × quantity
  },
  { timestamps: true, collection: "order_items" }
);

orderItemSchema.index({ orderId: 1 });

export default mongoose.model("OrderItem", orderItemSchema);
