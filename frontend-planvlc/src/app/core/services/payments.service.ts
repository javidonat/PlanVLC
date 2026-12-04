import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { ApiResponse } from '../models/api.model';
import { Order } from '../models/order.model';

// Lo que devuelve POST /api/payments/:orderId/intent. status: el del PaymentIntent de Stripe,
// "paid" si el pedido ya estaba pagado o "free" si es gratis (no hay nada que cobrar)
export interface PaymentIntentInfo {
  status: string;
  clientSecret: string | null;
}

// Solo habla con la API de pagos (Stripe): /api/payments
@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly api = inject(ApiService);

  // Crea o reutiliza el PaymentIntent del pedido (uno por pedido)
  async createIntent(orderId: string): Promise<ApiResponse<PaymentIntentInfo>> {
    return this.api.post<ApiResponse<PaymentIntentInfo>>(`payments/${orderId}/intent`, {});
  }

  // Confirma el pago en el backend (que lo comprueba en Stripe). Con Idempotency-Key: si se repite, no se confirma dos veces
  async confirm(orderId: string, idempotencyKey: string): Promise<ApiResponse<Order>> {
    return this.api.post<ApiResponse<Order>>(`payments/${orderId}/confirm`, {}, { headers: { 'Idempotency-Key': idempotencyKey } });
  }
}
