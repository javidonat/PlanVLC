import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideTicket } from '@lucide/angular';
import { ORDER_STATUS_LABELS, Order, PAYMENT_STATUS_LABELS } from '../../../../core/models/order.model';
import { priceText, sessionTimeText } from '../../../shop/utils/shop.utils';

// Un pedido: estado, fecha, total, sus líneas con el código de cada entrada y el pago.
// Solo UI. showUser: en la gestión de pedidos (admin) se ve también quién lo ha comprado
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
              }
            </div>
            <p class="font-semibold text-gris-900">{{ priceText(item.subtotal) }}</p>
          </li>
        }
      </ul>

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

  readonly priceText = priceText;
  readonly statusLabels = ORDER_STATUS_LABELS;
  readonly paymentLabels = PAYMENT_STATUS_LABELS;

  bookingFor(orderItemId: string) {
    return this.order().bookings.find(booking => booking.orderItemId === orderItemId) ?? null;
  }

  dateText(iso: string): string {
    return sessionTimeText({ startDateTime: iso, endDateTime: null });
  }
}
