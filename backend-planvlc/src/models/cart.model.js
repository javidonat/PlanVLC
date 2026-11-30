import mongoose from "mongoose";

const { Schema } = mongoose;

// Carrito de un usuario: uno por usuario y persistente (sigue ahí al cerrar sesión y volver).
// Relaciones: User 1 → 1 Cart (carts.userId) y Cart 1 → N CartItem (cartitems.cartId).
// Va aparte de los pedidos: en el checkout (fase futura) el carrito se convertirá en un Order
// con sus OrderItems (con el precio de ese momento), se cobrará el Payment, se crearán los Bookings,
// se descontará el stock de cada sesión y se vaciará el carrito
const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: [true, "El usuario es obligatorio"], unique: true },
    // Concurrencia (bloqueo pesimista): cada cambio del carrito empieza escribiendo aquí (sube en 1) dentro de
    // una transacción, y eso deja el carrito bloqueado hasta que termina. Ver lockCart en repos/cart.repo.js
    version: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Cart", cartSchema);
