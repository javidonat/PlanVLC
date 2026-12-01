import { Cart, CartItem, Plan, Session } from "../models/index.js";

// Consultas del carrito. Solo habla con la base de datos: las reglas (stock, cantidades, totales) van en el servicio.
// Las que cambian el carrito reciben la session de la transacción (ver utils/transaction.util.js)
const VISIBLE_PLAN = { status: "published", isActive: true, deletedAt: null };
const BOOKABLE_SESSION = () => ({ status: "published", isActive: true, deletedAt: null, startDateTime: { $gte: new Date() } });

// Lo que hace falta de la sesión y del plan para pintar el carrito y comprobar si se puede seguir comprando
const ITEM_POPULATE = [
  { path: "sessionId", select: "startDateTime endDateTime price currency stock status isActive deletedAt" },
  { path: "planId", select: "title slug status isActive deletedAt", populate: { path: "coverImage", select: "url alt" } },
];

// Sesión que se puede comprar: publicada, activa, que no ha empezado y de un plan que se ve en la tienda
const findBookableSession = async (sessionId, session) => {
  const found = await Session.findOne({ _id: sessionId, ...BOOKABLE_SESSION() })
    .select("planId price currency stock startDateTime")
    .session(session)
    .lean();
  if (!found) return null;
  return (await Plan.exists({ _id: found.planId, ...VISIBLE_PLAN }).session(session)) ? found : null;
};

const findCartByUser = (userId) => Cart.findOne({ userId }).lean();

// Bloqueo pesimista ("SELECT ... FOR UPDATE"): lo primero que hace cada cambio es ESCRIBIR en el carrito
// (sube version) dentro de la transacción. MongoDB deja el documento bloqueado para escritura hasta el commit:
// otra transacción que intente cambiar el mismo carrito no puede, y espera (se reintenta) hasta que esta termine.
// Si el usuario aún no tiene carrito, se crea (upsert). create = false → si no tiene, devuelve null sin crearlo
const lockCart = (userId, session, create = true) =>
  Cart.findOneAndUpdate({ userId }, { $inc: { version: 1 } }, { upsert: create, new: true, session }).lean();

// Líneas con su sesión y su plan (session: opcional, para leerlas dentro de una transacción, como el checkout)
const findItems = (cartId, session = null) =>
  CartItem.find({ cartId }).populate(ITEM_POPULATE).sort({ createdAt: 1 }).session(session).lean();

// "find": ¿ya está esta sesión en el carrito?
const findItemBySession = (cartId, sessionId, session) => CartItem.findOne({ cartId, sessionId }).session(session).lean();

// Una línea, pero solo si es de este carrito (así nadie toca el carrito de otro)
const findItem = (cartId, itemId, session) => CartItem.findOne({ _id: itemId, cartId }).session(session).lean();

// "insert into" (create con session necesita un array)
const createItem = (data, session) => CartItem.create([data], { session });

// "update": cambia la cantidad (y la fecha, si llega)
const updateItem = (itemId, changes, session) => CartItem.updateOne({ _id: itemId }, { $set: changes }, { session });

const deleteItem = (cartId, itemId, session) => CartItem.deleteOne({ _id: itemId, cartId }, { session });

const clearItems = (cartId, session) => CartItem.deleteMany({ cartId }, { session });

export default {
  findBookableSession, findCartByUser, lockCart, findItems, findItemBySession, findItem,
  createItem, updateItem, deleteItem, clearItems,
};
