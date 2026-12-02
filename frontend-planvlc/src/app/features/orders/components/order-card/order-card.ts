import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideTicket } from '@lucide/angular';
import { BOOKING_STATUS_LABELS, ORDER_STATUS_LABELS, Order, PAYMENT_STATUS_LABELS } from '../../../../core/models/order.model';
import { priceText, sessionTimeText } from '../../../shop/utils/shop.utils';

// Un pedido: estado, fecha, total, sus líneas con el código de cada entrada y el pago.
// Solo UI. showUser: en la gestión de pedidos (admin) se ve también quién lo ha comprado.
// canPay: si el pedido está pendiente, cuenta atrás de las plazas apartadas y botón "Pagar ahora" (emite pay)
@Component({
  selector: 'app-order-card',
  imports: [RouterLink, LucideTicket],
  template: `
    <article class="rounded-2xl border border-gris-200 bg-superficie p-5">
      <header class="flex flex-wrap items-start justify-between gap-3 border-b border-gris-200 pb-3">
        <div>
          <p class="font-bold text-gris-900">Pedido <span class="font-mono text-sm text-gris-500">#{{ order()._id.slice(-8).toUpperCase() }}</span></p>
          <p class="text-sm text-gris-500">Comprado el {{ dateText(order().createdAt) }}</p>
          @if (showUser() && order().userId; as user) {
            <p class="mt-1 text-sm text-gris-700">{{ user.name }} · <span class="text-gris-500">{{ user.email }}</span></p>
          }
        </div>
        <div class="text-right">
          <span class="rounded-full px-2.5 py-1 text-xs font-semibold"
            [class]="order().status === 'paid' ? 'bg-emerald-50 text-emerald-700' : order().status === 'cancelled' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'">
            {{ statusLabels[order().status] }}
          </span>
          <p class="mt-2 font-display text-2xl font-extrabold text-gris-900">{{ priceText(order().amount) }}</p>
        </div>
      </header>

      <ul class="divide-y divide-gris-100">
        @for (item of order().items; track item._id) {
          <li class="flex flex-wrap items-center justify-between gap-3 py-3">
            <div class="min-w-0">
              @if (item.planId) {
                <a [routerLink]="['/planes', item.planId.slug]" class="font-semibold text-gris-900 hover:text-marca-700 hover:underline">{{ item.title }}</a>
              } @else {
                <span class="font-semibold text-gris-900">{{ item.title }}</span>
              }
              <p class="text-sm text-gris-500">{{ dateText(item.startDateTime) }} · {{ item.quantity }} × {{ priceText(item.price) }}</p>
              @if (bookingFor(item._id); as booking) {
                <p class="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-marca-50 px-2 py-0.5 font-mono text-xs font-semibold text-marca-700">
                  <svg lucideTicket width="13" height="13"></svg> {{ booking.code }}
                </p>
                @if (booking.status !== 'confirmed') {
                  <span class="ml-2 text-xs font-semibold text-gris-500">{{ bookingLabels[booking.status] }}</span>
                }
              }
            </div>
            <p class="font-semibold text-gris-900">{{ priceText(item.subtotal) }}</p>
          </li>
        }
      </ul>

      @if (canPay() && order().status === 'pending') {
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3">
          @if (secondsLeft() > 0) {
            <p class="text-sm font-semibold text-amber-800">Tus plazas están apartadas: tienes <span class="font-mono">{{ countdown() }}</span> para pagar</p>
            <button type="button" (click)="pay.emit(order())" [disabled]="paying()"
              class="rounded-full bg-marca-600 px-5 py-2 text-sm font-semibold text-white hover:bg-marca-700 disabled:opacity-60">
              {{ paying() ? 'Pagando…' : 'Pagar ahora' }}
            </button>
          } @else {
            <p class="text-sm font-semibold text-amber-800">Se ha acabado el tiempo para pagar: las plazas se han liberado</p>
          }
        </div>
      }

      @if (order().payment; as payment) {
        <p class="border-t border-gris-200 pt-3 text-xs text-gris-500">
          Pago {{ paymentLabels[payment.status].toLowerCase() }}{{ payment.method === 'simulated' ? ' (simulado)' : '' }} · {{ priceText(payment.amount) }}
        </p>
      }
    </article>
  `,
})
export class OrderCard {
  order = input.required<Order>();
  showUser = input(false);
  canPay = input(false);
  paying = input(false);
  pay = output<Order>();

  // Cuenta atrás hasta expiresAt (se actualiza cada segundo)
  private readonly now = signal(Date.now());
  readonly secondsLeft = computed(() => {
    const expiresAt = this.order().bookings.find(booking => booking.expiresAt)?.expiresAt;
    return expiresAt ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - this.now()) / 1000)) : 0;
  });
  readonly countdown = computed(() => {
    const seconds = this.secondsLeft();
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  readonly priceText = priceText;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly paymentLabels = PAYMENT_STATUS_LABELS;
  readonly bookingLabels = BOOKING_STATUS_LABELS;

  bookingFor(orderItemId: string) {
    return this.order().bookings.find(booking => booking.orderItemId === orderItemId) ?? null;
  }

  dateText(iso: string): string {
    return sessionTimeText({ startDateTime: iso, endDateTime: null });
  }
}
