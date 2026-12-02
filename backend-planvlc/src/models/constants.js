// Estados del ciclo editorial. Los usan Plan y Session.
// (draft = borrador, published = publicado, cancelled = cancelado, finished = finalizado)
export const STATUSES = ["draft", "published", "cancelled", "finished"];

// Sesión (departure): los mismos + full = completa (todas las plazas vendidas; lo pone el pago confirmado)
export const SESSION_STATUSES = [...STATUSES, "full"];

// Estados propios de cada entidad. No sustituyen a isActive (interruptor del panel)
// ni a deletedAt (soft delete): describen la situación real de cada documento.

// Grupos de categorías (para agruparlas en el frontend)
export const CATEGORY_GROUPS = ["nightlife", "sports", "activities", "other"];

// Categoría: draft = en preparación, published = visible, archived = ya no se usa en planes nuevos
export const CATEGORY_STATUSES = ["draft", "published", "archived"];

// Lugar: open = abierto, renovation = en obras, temporarily_closed = cerrado temporalmente,
// permanently_closed = cerrado definitivamente
export const VENUE_STATUSES = ["open", "renovation", "temporarily_closed", "permanently_closed"];

// Tipos de organizador: discoteca, empresa, club, promotora
export const ORGANIZER_TYPES = ["nightclub", "company", "club", "promoter"];

// Organizador: pending = pendiente de verificar, verified = verificado, suspended = suspendido
export const ORGANIZER_STATUSES = ["pending", "verified", "suspended"];

// Usuario: active = cuenta normal, suspended = suspendido temporalmente, banned = bloqueado
export const USER_STATUSES = ["active", "suspended", "banned"];

// Tipos de imagen (images.type)
export const IMAGE_TYPES = ["cover", "gallery", "logo", "avatar"];

// Imágenes: a qué entidades puede pertenecer una imagen (images.entityType)
// y qué tipos de imagen admite cada una (images.type)
export const IMAGE_ENTITY_TYPES = {
  plan: ["cover", "gallery"],
  venue: ["cover", "gallery"],
  category: ["cover"],
  organizer: ["logo"],
  user: ["avatar"],
};

// Rol de administrador (roles.name). Es el que puede entrar al panel y gestionar usuarios y roles
export const ADMIN_ROLE = "admin";

// Rol de los clientes que se registran desde la web (POST /api/auth/register)
export const CLIENT_ROLE = "user";

// Compras (checkout). Pedido: pending = creado, aún sin pagar; paid = pagado; cancelled = cancelado
export const ORDER_STATUSES = ["pending", "paid", "cancelled"];

// Pago: pending = en curso, paid = cobrado, failed = rechazado
export const PAYMENT_STATUSES = ["pending", "paid", "failed"];

// Reserva (entradas): pending_payment = plazas apartadas esperando el pago (caduca a los 15 min),
// confirmed = pagada y válida, expired = caducada sin pagar (plazas liberadas), cancelled = anulada
export const BOOKING_STATUSES = ["pending_payment", "confirmed", "expired", "cancelled"];
