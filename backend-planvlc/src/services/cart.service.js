import cartRepo from "../repos/cart.repo.js";
import { withTransaction } from "../repos/utils/transaction.util.js";
import AppError from "./utils/AppError.js";

// Carrito: cada usuario tiene el suyo (sale de la sesión, nunca de la URL ni del body).
// Precios, subtotales, total y número de entradas se calculan SIEMPRE aquí con el precio actual de cada sesión:
// el frontend solo envía qué sesión y cuántas entradas.
// El stock no se descuenta al añadir al carrito (eso será en el checkout), pero no se deja pedir más de las plazas
// que quedan, y GET /api/cart avisa si una línea ya no se puede comprar (fecha pasada, plan retirado o sin plazas).
//
// Concurrencia (bloqueo pesimista): cada cambio va en una transacción de MongoDB que empieza bloqueando
// el carrito del usuario (cartRepo.lockCart: escribe en él, sube version). Mientras dura, ninguna otra petición
// puede cambiar ese carrito: espera a que termine y entonces lee lo que ha quedado. Así dos "añadir" a la vez
// nunca se pisan (qty++ correcto) y las comprobaciones (máximo, plazas) siempre se hacen con los datos reales.
// Y si algo falla a mitad (p. ej. al juntar dos líneas), la transacción deshace todo: o todo o nada.
// La idempotencia (no repetir un POST) la hace middleware/idempotency.js

export const MAX_QUANTITY = 10; // entradas por línea

const round2 = (value) => Math.round(value * 100) / 100;
const placesText = (stock) => (stock === 1 ? "Solo queda 1 plaza" : `Solo quedan ${stock} plazas`);

// Comprueba que la cantidad cabe: máximo por línea y plazas que quedan (stock null = sin límite)
const ensureQuantity = (session, quantity) => {
  if (quantity > MAX_QUANTITY) {
    throw new AppError(`Puedes añadir como máximo ${MAX_QUANTITY} entradas de la misma fecha`, 409);
  }
  if (session.stock !== null && session.stock !== undefined && quantity > session.stock) {
    const message = session.stock === 0 ? "No quedan plazas para esta fecha" : `${placesText(session.stock)} para esta fecha`;
    throw new AppError(message, 409);
  }
};

const getBookableSession = async (sessionId, transaction) => {
  const session = await cartRepo.findBookableSession(sessionId, transaction);
  if (!session) throw new AppError("Esta fecha ya no está disponible", 404);
  return session;
};

// ¿Se puede seguir comprando esta línea? Devuelve el motivo si no (también lo usa el checkout)
export const itemIssue = (item) => {
  const { sessionId: session, planId: plan } = item;
  if (!session || !plan) return "Este plan ya no existe";
  const planVisible = plan.status === "published" && plan.isActive && !plan.deletedAt;
  const sessionVisible = ["published", "full"].includes(session.status) && session.isActive && !session.deletedAt;
  if (!planVisible || !sessionVisible) return "Este plan ya no está a la venta";
  if (new Date(session.startDateTime) < new Date()) return "Esta fecha ya ha pasado";
  if (session.stock !== null && session.stock !== undefined) {
    if (session.stock === 0) return "No quedan plazas para esta fecha";
    if (item.quantity > session.stock) return `${placesText(session.stock)}: baja la cantidad`;
  }
  return null;
};

// El carrito con sus líneas y los cálculos. Las líneas con problemas no cuentan en el total
const buildCart = async (userId) => {
  const cart = await cartRepo.findCartByUser(userId);
  const rawItems = cart ? await cartRepo.findItems(cart._id) : [];
  const items = rawItems.map((item) => {
    const issue = itemIssue(item);
    const unitPrice = item.sessionId?.price ?? 0;
    const { sessionId: session, planId: plan } = item;
    return {
      _id: item._id,
      quantity: item.quantity,
      unitPrice,
      subtotal: round2(unitPrice * item.quantity),
      available: !issue,
      issue,
      plan: plan && { _id: plan._id, title: plan.title, slug: plan.slug, coverImage: plan.coverImage ?? null },
      session: session && {
        _id: session._id,
        startDateTime: session.startDateTime,
        endDateTime: session.endDateTime,
        price: session.price,
        currency: session.currency,
        stock: session.stock,
      },
    };
  });
  const valid = items.filter((item) => item.available);
  return {
    _id: cart?._id ?? null,
    items,
    totalItems: valid.reduce((total, item) => total + item.quantity, 0),
    total: round2(valid.reduce((total, item) => total + item.subtotal, 0)),
    currency: "EUR",
    hasIssues: valid.length !== items.length,
    maxQuantity: MAX_QUANTITY,
  };
};

// GET /api/cart
const getCart = (user) => buildCart(user.id);

// POST /api/cart/items. Si la sesión ya está en el carrito no se duplica: se suma la cantidad (qty++)
const addItem = async (user, { sessionId, quantity }) => {
  const created = await withTransaction(async (transaction) => {
    const cart = await cartRepo.lockCart(user.id, transaction);
    const session = await getBookableSession(sessionId, transaction);
    const existing = await cartRepo.findItemBySession(cart._id, sessionId, transaction);
    const newQuantity = (existing?.quantity ?? 0) + quantity;
    ensureQuantity(session, newQuantity);

    if (existing) await cartRepo.updateItem(existing._id, { quantity: newQuantity }, transaction);
    else await cartRepo.createItem({ cartId: cart._id, planId: session.planId, sessionId, quantity }, transaction);
    return !existing;
  });
  return { created, cart: await buildCart(user.id) };
};

// PUT /api/cart/items/:id. Cambia la cantidad y/o la fecha (otra sesión del mismo plan).
// Si la nueva fecha ya estaba en el carrito, se juntan las dos líneas en una (las dos escrituras van juntas)
const updateItem = async (user, itemId, { quantity, sessionId }) => {
  await withTransaction(async (transaction) => {
    const cart = await cartRepo.lockCart(user.id, transaction, false);
    const item = cart && (await cartRepo.findItem(cart._id, itemId, transaction));
    if (!item) throw new AppError("Esta línea no está en tu carrito", 404);

    const targetSessionId = sessionId ?? String(item.sessionId);
    const session = await getBookableSession(targetSessionId, transaction);
    if (String(session.planId) !== String(item.planId)) {
      throw new AppError("Solo puedes cambiar a otra fecha del mismo plan", 400);
    }
    const newQuantity = quantity ?? item.quantity;

    const changesSession = String(targetSessionId) !== String(item.sessionId);
    const other = changesSession ? await cartRepo.findItemBySession(cart._id, targetSessionId, transaction) : null;
    ensureQuantity(session, (other?.quantity ?? 0) + newQuantity);

    if (other) {
      await cartRepo.updateItem(other._id, { quantity: other.quantity + newQuantity }, transaction);
      await cartRepo.deleteItem(cart._id, item._id, transaction);
    } else {
      await cartRepo.updateItem(item._id, { quantity: newQuantity, sessionId: targetSessionId }, transaction);
    }
  });
  return buildCart(user.id);
};

// DELETE /api/cart/items/:id
const removeItem = async (user, itemId) => {
  await withTransaction(async (transaction) => {
    const cart = await cartRepo.lockCart(user.id, transaction, false);
    const { deletedCount } = cart ? await cartRepo.deleteItem(cart._id, itemId, transaction) : { deletedCount: 0 };
    if (!deletedCount) throw new AppError("Esta línea no está en tu carrito", 404);
  });
  return buildCart(user.id);
};

// DELETE /api/cart/clear
const clearCart = async (user) => {
  await withTransaction(async (transaction) => {
    const cart = await cartRepo.lockCart(user.id, transaction, false);
    if (cart) await cartRepo.clearItems(cart._id, transaction);
  });
  return buildCart(user.id);
};

export default { getCart, addItem, updateItem, removeItem, clearCart };
