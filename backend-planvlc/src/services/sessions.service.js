import mongoose from "mongoose";
import { listLimit, toList } from "./utils/list.util.js";
import sessionsRepo from "../repos/sessions.repo.js";
import plansRepo from "../repos/plans.repo.js";
import AppError from "./utils/AppError.js";
import { generateUniqueSku } from "./utils/sku.js";

// El servicio contiene la lógica de negocio
// No sabe nada de HTTP (req, res), solo trabaja con datos

// Campos que se pueden enviar desde fuera (el resto se ignora)
// sku, isActive y deletedAt no están: los gestiona el servidor
const FIELDS = ["planId", "startDateTime", "endDateTime", "price", "capacity", "stock", "status"];

// ---------- Funciones auxiliares ----------

const validateId = (id) => {
  // Comprobamos que el id tiene formato válido de MongoDB antes de buscar
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("El id de la sesión no es válido", 400);
  }
};

// Se queda solo con los campos permitidos que vengan en el body
const pickFields = (body = {}) => {
  const data = {};
  for (const field of FIELDS) {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  }
  return data;
};

// planId puede llegar poblado ({ _id, title... }) o solo como id
const planIdOf = (session) => session.planId?._id ?? session.planId;

// Reglas entre campos con los datos finales (lo que ya había + lo que se envía).
// Zod solo las comprueba si llegan los dos campos en la misma petición
const validateRules = (data) => {
  if (data.endDateTime && new Date(data.endDateTime) <= new Date(data.startDateTime)) {
    throw new AppError("La fecha de fin debe ser posterior a la de inicio", 400);
  }
  if (data.stock != null && data.capacity != null && data.stock > data.capacity) {
    throw new AppError("El stock no puede superar el aforo", 400);
  }
};

// ---------- Integridad con las reservas ----------
// Plazas vendidas + apartadas (checkouts sin pagar) de la sesión
const seatsTaken = (session) => (session.bookedParticipants ?? 0) + (session.reservedParticipants ?? 0);
// Filtro "no se ha vendido ni apartado nada": va en la misma operación que desactivar o eliminar,
// así una compra que llegue a la vez no se puede colar entre la comprobación y el cambio
const NOTHING_TAKEN = { bookedParticipants: { $in: [0, null] }, reservedParticipants: { $in: [0, null] } };
// Filtro "siguen vendidas y apartadas las mismas que cuando se comprobó" (para editar el aforo o el stock)
const sameSeatsAs = (session) => ({
  bookedParticipants: { $in: session.bookedParticipants ? [session.bookedParticipants] : [0, null] },
  reservedParticipants: { $in: session.reservedParticipants ? [session.reservedParticipants] : [0, null] },
});
const takenText = (session) => `tiene ${seatsTaken(session)} ${seatsTaken(session) === 1 ? "plaza vendida o reservada" : "plazas vendidas o reservadas"}`;

// Con entradas vendidas o reservadas: el aforo no baja de ellas, el stock no supera las plazas libres y no se puede
// cancelar ni pasar a borrador (los que han comprado se quedarían sin evento)
const validateSeats = (current, data) => {
  const taken = seatsTaken(current);
  if (!taken) return;
  const next = { ...current, ...data };
  if (next.capacity != null && next.capacity < taken) {
    throw new AppError(`El aforo no puede ser menor que las plazas ya vendidas o reservadas (${taken})`, 409);
  }
  if (next.capacity != null && next.stock != null && next.stock > next.capacity - taken) {
    throw new AppError(`El stock no puede superar las plazas libres (${next.capacity - taken}): la sesión ${takenText(current)}`, 409);
  }
  if (["cancelled", "draft"].includes(data.status)) {
    throw new AppError(`No se puede ${data.status === "cancelled" ? "cancelar" : "pasar a borrador"}: la sesión ${takenText(current)}`, 409);
  }
};

// Una sesión nueva (o a la que se le cambia la fecha) no puede empezar en el pasado
const validateStartDate = (startDateTime) => {
  if (startDateTime && new Date(startDateTime) < new Date()) {
    throw new AppError("La fecha de inicio no puede estar en el pasado", 400);
  }
};

// El aforo de la sesión no puede superar el del lugar donde se celebra el plan (si el lugar tiene aforo)
const validateVenueCapacity = (capacity, plan) => {
  const venueCapacity = plan?.venueId?.capacity;
  if (capacity != null && venueCapacity != null && capacity > venueCapacity) {
    throw new AppError(`El aforo no puede superar el del lugar (${venueCapacity} personas)`, 400);
  }
};

// Reglas de negocio con status: un plan cancelado o finalizado no tiene sesiones nuevas ni sesiones
// en borrador o publicadas (las que ya tenía se pueden cancelar, finalizar o editar)
const CLOSED_PLAN_STATUSES = ["cancelled", "finished"];
const OPEN_SESSION_STATUSES = ["draft", "published"];

const validatePlanStatus = (plan, message) => {
  if (CLOSED_PLAN_STATUSES.includes(plan?.status)) {
    const state = plan.status === "cancelled" ? "cancelado" : "finalizado";
    throw new AppError(`${message}: el plan está ${state}`, 400);
  }
};

// Recalcula los datos derivados del plan (priceFrom y nextSessionAt) a partir de sus próximas sesiones.
// Se llama cada vez que se crea, modifica, activa/desactiva o elimina una sesión
const updatePlanFromSessions = async (planId) => {
  const sessions = await sessionsRepo.findUpcomingByPlan(planId);
  if (sessions.length === 0) {
    await plansRepo.updateDerived(planId, { priceFrom: 0, nextSessionAt: null });
    return;
  }
  const priceFrom = Math.min(...sessions.map((s) => s.price));
  const nextSessionAt = new Date(Math.min(...sessions.map((s) => new Date(s.startDateTime).getTime())));
  await plansRepo.updateDerived(planId, { priceFrom, nextSessionAt });
};

// ---------- Operaciones ----------


// "2027-10" → { from: 1/10/2027, to: 1/11/2027 } (UTC).
// Se amplía un día por cada lado: el frontend coloca cada sesión en su día con la hora local
const monthRange = (month) => {
  const [year, m] = month.split("-").map(Number);
  const DAY = 24 * 60 * 60 * 1000;
  return { from: new Date(Date.UTC(year, m - 1, 1) - DAY), to: new Date(Date.UTC(year, m, 1) + DAY) };
};

// GET /: todas o, con filtros, orden y página, las que se piden (listado del panel).
// Con month, todas las de ese mes sin paginar (vista calendario)
const getAllSessions = async ({ month, ...params } = {}) => {
  // El buscador encuentra la sesión por el título de su plan o por su SKU
  const query = params.search ? { ...params, searchPlanIds: await plansRepo.findIdsByTitle(params.search) } : params;
  if (month) {
    const { page, limit, ...filters } = query;
    return toList(await sessionsRepo.findAll({ ...filters, ...monthRange(month) }));
  }
  const limit = listLimit(query);
  const result = await sessionsRepo.findAll({ ...query, limit });
  return toList(result, query.page, limit);
};

const getActiveSessions = async () => {
  return sessionsRepo.findActive();
};

const getDeletedSessions = async () => {
  return sessionsRepo.findDeleted();
};

// GET /:id
const getSessionById = async (id) => {
  validateId(id);

  const session = await sessionsRepo.findById(id);
  if (!session) {
    throw new AppError("Sesión no encontrada", 404);
  }
  return session;
};

// POST: crea una sesión nueva. El SKU se genera a partir del plan y la fecha de inicio
const createSession = async (body) => {
  const data = pickFields(body);
  validateRules(data);
  validateStartDate(data.startDateTime);

  const plan = await plansRepo.findSlugById(data.planId);
  if (!plan) {
    throw new AppError("El plan indicado no existe", 400);
  }
  if (!plan.isActive) {
    throw new AppError("El plan indicado está desactivado", 400);
  }
  validatePlanStatus(plan, "No se pueden crear sesiones");
  validateVenueCapacity(data.capacity, plan);

  // Si no se indica el stock (o llega vacío), al crearla todas las plazas están libres (stock = aforo)
  if (data.stock == null) {
    data.stock = data.capacity ?? null;
  }

  const sku = await generateUniqueSku(plan.slug, data.startDateTime);
  const session = await sessionsRepo.create({ ...data, sku });
  await updatePlanFromSessions(data.planId);
  return session;
};

// PATCH /:id: modifica solo los campos que se envían y deja el resto igual
const updateSession = async (id, body) => {
  validateId(id);

  const data = pickFields(body);
  delete data.planId; // una sesión no se cambia de plan
  if (Object.keys(data).length === 0) {
    throw new AppError("No se ha enviado ningún campo válido para modificar", 400);
  }

  const current = await sessionsRepo.findById(id);
  if (!current) {
    throw new AppError("Sesión no encontrada", 404);
  }
  validateRules({ ...current, ...data });
  validateSeats(current, data);
  validateStartDate(data.startDateTime); // solo si se cambia la fecha (se pueden editar sesiones ya pasadas)
  if (OPEN_SESSION_STATUSES.includes(data.status)) {
    validatePlanStatus(current.planId, "No se puede poner la sesión en borrador ni publicarla");
  }

  // Si cambia el aforo, se comprueba con el del lugar del plan
  if (data.capacity != null) {
    validateVenueCapacity(data.capacity, await plansRepo.findSlugById(planIdOf(current)));
  }

  // Si cambia la fecha de inicio, cambia el SKU
  const startChanged =
    data.startDateTime && new Date(data.startDateTime).getTime() !== new Date(current.startDateTime).getTime();
  if (startChanged && current.planId?.slug) {
    data.sku = await generateUniqueSku(current.planId.slug, data.startDateTime);
  }

  // Solo si entretanto no ha cambiado lo vendido/apartado (si no, el stock del formulario ya no vale)
  const session = await sessionsRepo.update(id, data, sameSeatsAs(current));
  if (!session) {
    if (await sessionsRepo.findById(id)) throw new AppError("Alguien acaba de comprar o liberar plazas de esta sesión. Recarga y vuelve a guardar", 409);
    throw new AppError("Sesión no encontrada", 404);
  }
  await updatePlanFromSessions(planIdOf(session));
  return session;
};

// PATCH /:id/active: activa o desactiva la sesión
const setActive = async (id, body) => {
  validateId(id);

  if (typeof body?.isActive !== "boolean") {
    throw new AppError("isActive es obligatorio y debe ser true o false", 400);
  }

  // No se puede activar una sesión de un plan desactivado
  if (body.isActive) {
    const current = await sessionsRepo.findAnyById(id);
    const plan = current && (await plansRepo.findSlugById(current.planId));
    if (current && !plan?.isActive) {
      throw new AppError("No se puede activar: su plan está desactivado. Activa el plan primero", 409);
    }
  }

  // El repositorio solo actualiza sesiones con deletedAt: null (una eliminada no se reactiva).
  // Para desactivarla no puede tener entradas vendidas ni reservadas
  const session = await sessionsRepo.setActive(id, { isActive: body.isActive }, body.isActive ? {} : NOTHING_TAKEN);
  if (session) {
    await updatePlanFromSessions(planIdOf(session));
    return session;
  }
  const current = await sessionsRepo.findAnyById(id);
  if (current && !current.deletedAt && seatsTaken(current)) {
    throw new AppError(`No se puede desactivar: la sesión ${takenText(current)}`, 409);
  }

  // No se ha actualizado nada: o no existe, o está eliminada
  if (await sessionsRepo.existsById(id)) {
    throw new AppError("La sesión está eliminada y no se puede activar ni desactivar", 409);
  }
  throw new AppError("Sesión no encontrada", 404);
};

// PATCH /:id/softdelete: isActive = false y deletedAt = ahora (el documento no se borra)
const softDeleteSession = async (id) => {
  validateId(id);

  // No se puede eliminar si tiene entradas vendidas o reservadas (sus reservas apuntan a ella)
  const session = await sessionsRepo.softDelete(id, NOTHING_TAKEN);
  if (!session) {
    const current = await sessionsRepo.findAnyById(id);
    if (current && !current.deletedAt && seatsTaken(current)) {
      throw new AppError(`No se puede eliminar: la sesión ${takenText(current)}`, 409);
    }
    throw new AppError("Sesión no encontrada", 404);
  }
  await updatePlanFromSessions(planIdOf(session));
  return session;
};

export default {
  getAllSessions,
  getActiveSessions,
  getDeletedSessions,
  getSessionById,
  createSession,
  updateSession,
  setActive,
  softDeleteSession,
};
