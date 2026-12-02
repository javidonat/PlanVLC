import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { ApiPagedResponse, ApiResponse } from '../models/api.model';
import { BookingListItem, BookingStatus, Order, OrderStatus } from '../models/order.model';

// Solo habla con la API de compras: POST /api/checkout, /api/orders y GET /api/bookings
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly api = inject(ApiService);

  // Convierte el carrito en un pedido. Lleva Idempotency-Key: si se repite, no se compra dos veces
  async checkout(idempotencyKey: string): Promise<ApiResponse<Order>> {
    return this.api.post<ApiResponse<Order>>('checkout', {}, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  // Paga un pedido pendiente (pago simulado). Con Idempotency-Key: si se repite, no se cobra dos veces
  async pay(orderId: string, idempotencyKey: string): Promise<ApiResponse<Order>> {
    return this.api.post<ApiResponse<Order>>(`orders/${orderId}/pay`, {}, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  // Mis compras
  async getMine(page: number): Promise<ApiPagedResponse<Order>> {
    return this.api.get<ApiPagedResponse<Order>>('orders/me', { params: { page, limit: 10 } });
  }

  // Gestión de pedidos (admin)
  async getAll(page: number, status: OrderStatus | '' = ''): Promise<ApiPagedResponse<Order>> {
    return this.api.get<ApiPagedResponse<Order>>('orders', { params: { page, limit: 10, status } });
  }

  // Listado de reservas (admin)
  async getBookings(page: number, status: BookingStatus | '' = ''): Promise<ApiPagedResponse<BookingListItem>> {
    return this.api.get<ApiPagedResponse<BookingListItem>>('bookings', { params: { page, limit: 10, status } });
  }
}
