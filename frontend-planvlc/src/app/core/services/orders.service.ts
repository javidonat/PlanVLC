import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { ApiPagedResponse, ApiResponse } from '../models/api.model';
import { Order, OrderStatus } from '../models/order.model';

// Solo habla con la API de compras: POST /api/checkout y GET /api/orders
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly api = inject(ApiService);

  // Convierte el carrito en un pedido. Lleva Idempotency-Key: si se repite, no se compra dos veces
  async checkout(idempotencyKey: string): Promise<ApiResponse<Order>> {
    return this.api.post<ApiResponse<Order>>('checkout', {}, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  // Mis compras
  async getMine(page: number): Promise<ApiPagedResponse<Order>> {
    return this.api.get<ApiPagedResponse<Order>>('orders/me', { params: { page, limit: 10 } });
  }

  // Gestión de pedidos (admin)
  async getAll(page: number, status: OrderStatus | '' = ''): Promise<ApiPagedResponse<Order>> {
    return this.api.get<ApiPagedResponse<Order>>('orders', { params: { page, limit: 10, status } });
  }
}
