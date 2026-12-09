import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StripeCardElement } from '@stripe/stripe-js';
import { AlertService } from '../../../../core/services/alert.service';
import { Order } from '../../../../core/models/order.model';
import { EMPTY_PAGINATION, Pagination } from '../../../../core/models/api.model';
import { OrdersService } from '../../../../core/services/orders.service';
import { PaymentsService } from '../../../../core/services/payments.service';
import { StripeService } from '../../../../core/services/stripe.service';
import { AuthStore } from '../../../../core/stores/auth.store';
import { apiError } from '../../../../core/interceptors/error.interceptor';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { Pagination as PaginationControl } from '../../../../shared/components/pagination/pagination';
import { OrderCard } from '../../components/order-card/order-card';
import { CardPaymentForm } from '../../components/card-payment-form/card-payment-form';

// Mis compras (/perfil/compras): los pedidos del usuario de la sesión, los más nuevos primero,
// con sus entradas (código de cada reserva) y el pago. Un pedido pendiente se paga desde aquí con Stripe:
//   1. POST /api/payments/:id/intent → client_secret (siempre el mismo PaymentIntent para ese pedido)
//   2. stripe.confirmCardPayment(client_secret) con la tarjeta (Stripe.js)
//   3. POST /api/payments/:id/confirm → el backend lo comprueba en Stripe y confirma las entradas
// Tras el checkout se llega con ?pagar=<id> y se abre directamente el pago de ese pedido
// antes de que caduque la reserva
@Component({
  selector: 'app-my-orders-page',
  imports: [RouterLink, SkeletonLoader, ErrorState, PaginationControl, OrderCard, CardPaymentForm],
  template: `
    <!-- La cabecera de la cuenta (avatar, nombre y pestañas) la pone AccountLayout -->
    <section class="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <header class="mb-6">
        <h2 class="text-2xl font-bold text-gris-900 sm:text-3xl">Mis compras</h2>
        <p class="mt-1 text-sm text-gris-500">Tus pedidos, del más reciente al más antiguo, con el código de cada entrada.</p>
      </header>

      @if (loading()) {
        <app-skeleton-loader [count]="3" label="Cargando compras" />
      } @else if (error(); as message) {
        <app-error-state [message]="message" (retry)="load(pagination().page)" />
      } @else if (!orders().length) {
        <div class="rounded-2xl border border-dashed border-gris-300 bg-superficie px-6 py-14 text-center">
          <p class="text-lg font-bold text-gris-900">Todavía no has comprado nada</p>
          <p class="mt-1 text-sm text-gris-500">Cuando compres entradas, aparecerán aquí con su código.</p>
          <a routerLink="/planes" class="mt-5 inline-block rounded-full bg-marca-600 px-6 py-3 font-semibold text-white hover:bg-marca-700">Ver planes</a>
        </div>
      } @else {
        <div class="space-y-4">
          @for (order of orders(); track order._id) {
            <app-order-card [order]="order" [canPay]="!auth.isAdmin()" [paying]="payingId() === order._id" (pay)="onPay($event)" />
          }
        </div>
        <app-pagination [page]="pagination().page" [totalPages]="pagination().totalPages" (pageChange)="load($event)" />
      }
    </section>

    @if (checkout(); as current) {
      <app-card-payment-form [card]="current.card" [amount]="current.order.amount" [expiresAt]="expiresAtOf(current.order)" [processing]="processing()" [error]="cardError()"
        (pay)="onCardSubmit()" (cancel)="closeCheckout()" />
    }
  `,
})
export class MyOrdersPage implements OnInit {
  private readonly service = inject(OrdersService);
  private readonly payments = inject(PaymentsService);
  private readonly stripe = inject(StripeService);
  private readonly alerts = inject(AlertService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthStore);
  // Una Idempotency-Key por pedido para confirmar: si se pulsa dos veces o se reintenta, no se confirma dos veces
  private readonly confirmKeys = new Map<string, string>();

  readonly orders = signal<Order[]>([]);
  readonly pagination = signal<Pagination>(EMPTY_PAGINATION);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly payingId = signal<string | null>(null);
  // Ventana de pago abierta: el pedido, su client_secret y el campo de tarjeta de Stripe
  readonly checkout = signal<{ order: Order; clientSecret: string; card: StripeCardElement } | null>(null);
  readonly processing = signal(false);
  readonly cardError = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load(1);
    await this.recoverPaidOrders();
    // Recién hecho el checkout: se abre el pago de ese pedido
    const orderId = this.route.snapshot.queryParamMap.get('pagar');
    if (orderId) {
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
      const order = this.orders().find(o => o._id === orderId && o.status === 'pending');
      if (order && !this.auth.isAdmin()) void this.onPay(order);
    }
  }

  async load(page: number): Promise<void> {
    try {
      this.loading.set(true);
      this.error.set(null);
      const res = await this.service.getMine(page);
      this.orders.set(res.data);
      this.pagination.set({ total: res.total, page: res.page, limit: res.limit, totalPages: res.totalPages });
    } catch (error) {
      this.error.set(apiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  // "Pagar ahora": pide el PaymentIntent y abre la ventana de la tarjeta
  async onPay(order: Order): Promise<void> {
    if (this.payingId() || this.checkout()) return;
    try {
      this.payingId.set(order._id);
      const { data } = await this.payments.createIntent(order._id);
      if (data.status === 'paid') return void (await this.load(this.pagination().page)); // ya estaba pagado
      // Gratis, o ya cobrado en Stripe (p. ej. se pagó y se recargó la página): solo falta confirmarlo
      if (data.status === 'free' || data.status === 'succeeded' || !data.clientSecret) return void (await this.confirm(order));
      this.cardError.set(null);
      const card = await this.stripe.createCardElement().catch((error: Error) => void this.alerts.error(error.message));
      if (card) this.checkout.set({ order, clientSecret: data.clientSecret, card });
    } catch {
      // El interceptor ya muestra el error del backend (reserva caducada...)
    } finally {
      this.payingId.set(null);
    }
  }

  // Pagar en la ventana: Stripe cobra la tarjeta y después el backend lo comprueba y confirma
  async onCardSubmit(): Promise<void> {
    const current = this.checkout();
    if (!current || this.processing()) return; // doble click
    try {
      this.processing.set(true);
      this.cardError.set(null);
      const stripeError = await this.stripe.confirmCardPayment(current.clientSecret, current.card);
      if (stripeError) return this.cardError.set(stripeError); // tarjeta rechazada, datos incompletos... se puede reintentar
      await this.confirm(current.order);
    } finally {
      this.processing.set(false);
    }
  }

  expiresAtOf(order: Order): string | null {
    return order.bookings.find(booking => booking.expiresAt)?.expiresAt ?? null;
  }

  // Si se pagó en Stripe pero se cerró o recargó la página antes de confirmar, al volver aquí se confirma solo
  // (el backend lo comprueba en Stripe; si no está cobrado no hace nada)
  private async recoverPaidOrders(): Promise<void> {
    if (this.auth.isAdmin()) return;
    const started = this.orders().filter(order =>
      order.status === 'pending' && order.payment?.method === 'card' && new Date(this.expiresAtOf(order) ?? 0).getTime() > Date.now());
    for (const order of started) {
      try {
        const { data } = await this.payments.createIntent(order._id);
        if (data.status === 'succeeded') await this.confirm(order);
      } catch {
        // El interceptor ya avisa
      }
    }
  }

  closeCheckout(): void {
    if (this.processing()) return;
    this.checkout.set(null); // el PaymentIntent se queda: al volver a pulsar "Pagar ahora" se reutiliza
  }

  // POST /confirm. Si no hay respuesta (red, timeout), se guarda la clave para reintentar sin confirmar dos veces
  private async confirm(order: Order): Promise<void> {
    if (!this.confirmKeys.has(order._id)) this.confirmKeys.set(order._id, crypto.randomUUID());
    try {
      const res = await this.payments.confirm(order._id, this.confirmKeys.get(order._id)!);
      this.confirmKeys.delete(order._id);
      this.checkout.set(null);
      this.alerts.success(res.message ?? '¡Pago realizado!');
    } catch (error) {
      if (apiError(error).status) {
        this.confirmKeys.delete(order._id);
        this.checkout.set(null); // el interceptor ya enseña el motivo
      } else {
        const message = 'No hemos podido confirmar el pago. Vuelve a pulsar "Pagar": no se te cobrará dos veces';
        if (this.checkout()) this.cardError.set(message);
        else this.alerts.error(message);
      }
    } finally {
      await this.load(this.pagination().page);
    }
  }
}
