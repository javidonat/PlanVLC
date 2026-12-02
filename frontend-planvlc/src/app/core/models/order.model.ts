// Pedidos (compras). Backend: POST /api/checkout (crea el pedido), POST /api/orders/:id/pay (lo paga),
// GET /api/orders/me · /api/orders (admin) y GET /api/bookings (reservas, admin).
// El checkout convierte el carrito en 4 tablas: Order, OrderItem (líneas), Payment (pago) y Booking (entradas).
// Las plazas quedan apartadas unos minutos (expiresAt): si no se paga a tiempo, la reserva caduca

export type OrderStatus = 'pending' | 'paid' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed';
export type BookingStatus = 'pending_payment' | 'confirmed' | 'expired' | 'cancelled';

export interface OrderItem {
  _id: string;
  planId: { _id: string; slug: string } | null; // null si el plan ya no existe
  sessionId: string; // la variante (fecha)
  title: string; // título del plan al comprar
  startDateTime: string; // fecha de la sesión al comprar
  price: number; // precio por entrada al comprar
  quantity: number;
  subtotal: number;
}

export interface Payment {
  _id: string;
  amount: number;
  currency: string;
  method: string; // "simulated" hasta que haya pasarela de pago
  status: PaymentStatus;
}

export interface Booking {
  _id: string;
  orderItemId: string;
  sessionId: string;
  code: string; // código de la entrada, ej. "PVLC-3F9A1C2B"
  quantity: number;
  amount: number;
  status: BookingStatus;
  expiresAt: string | null; // hasta cuándo se puede pagar (pending_payment)
}

// Una reserva en el listado de reservas (admin): con el usuario, el plan y la fecha
export interface BookingListItem extends Omit<Booking, 'sessionId'> {
  orderId: string;
  userId: { _id: string; name: string; email: string } | null;
  planId: { _id: string; title: string; slug: string } | null;
  sessionId: { _id: string; startDateTime: string } | null;
  createdAt: string;
}

export interface Order {
  _id: string;
  userId: { _id: string; name: string; email: string } | null;
  amount: number;
  currency: string;
  status: OrderStatus;
  createdAt: string;
  items: OrderItem[];
  payment: Payment | null;
  bookings: Booking[];
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = { pending: 'Pendiente de pago', paid: 'Pagado', cancelled: 'Cancelado' };
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = { pending: 'Pendiente', paid: 'Cobrado', failed: 'Rechazado' };
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: 'Pendiente de pago',
  confirmed: 'Confirmada',
  expired: 'Caducada',
  cancelled: 'Cancelada',
};
