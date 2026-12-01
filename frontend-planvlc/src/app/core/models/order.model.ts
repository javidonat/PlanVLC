// Pedidos (compras). Backend: POST /api/checkout (crea el pedido) y GET /api/orders/me · /api/orders (admin).
// El checkout convierte el carrito en 4 tablas: Order, OrderItem (líneas), Payment (pago) y Booking (entradas)

export type OrderStatus = 'pending' | 'paid' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed';
export type BookingStatus = 'confirmed' | 'cancelled';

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

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = { pending: 'Pendiente', paid: 'Pagado', cancelled: 'Cancelado' };
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = { pending: 'Pendiente', paid: 'Cobrado', failed: 'Rechazado' };
