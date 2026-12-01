import { Component, input, output } from '@angular/core';
import { LucideLoaderCircle, LucideLock, LucideTrash2 } from '@lucide/angular';
import { priceText } from '../../../shop/utils/shop.utils';

// Resumen del carrito: número de entradas, total y botones. Solo UI: los importes llegan calculados
// por el backend. "Finalizar compra" avisa al padre (checkout), que crea el pedido (pedido → pago → reservas)
@Component({
  selector: 'app-cart-summary',
  imports: [LucideLoaderCircle, LucideLock, LucideTrash2],
  template: `
    <section class="rounded-2xl border border-gris-200 bg-superficie p-5 sm:p-6" aria-labelledby="cart-summary-title">
      <h2 id="cart-summary-title" class="text-xl font-bold text-gris-900">Resumen</h2>
      <dl class="mt-4 space-y-2 text-sm">
        <div class="flex justify-between text-gris-600">
          <dt>Entradas</dt><dd class="font-semibold text-gris-900">{{ totalItems() }}</dd>
        </div>
        <div class="flex justify-between text-gris-600">
          <dt>Subtotal</dt><dd class="font-semibold text-gris-900">{{ priceText(total()) }}</dd>
        </div>
        <div class="flex items-end justify-between border-t border-gris-200 pt-3">
          <dt class="font-bold text-gris-900">Total</dt>
          <dd class="font-display text-3xl font-extrabold text-gris-900">{{ priceText(total()) }}</dd>
        </div>
      </dl>
      @if (hasIssues()) {
        <p class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Hay entradas que ya no se pueden comprar: no cuentan en el total. Cámbialas de fecha o quítalas.</p>
      }
      <button type="button" (click)="checkout.emit()" [disabled]="busy() || paying() || hasIssues() || !totalItems()"
        class="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-marca-600 px-5 py-3 font-semibold text-white transition hover:bg-marca-700 disabled:cursor-not-allowed disabled:opacity-60">
        @if (paying()) {
          <svg lucideLoaderCircle width="17" height="17" class="animate-spin"></svg> Procesando compra...
        } @else {
          <svg lucideLock width="17" height="17"></svg> Finalizar compra
        }
      </button>
      <p class="mt-2 text-center text-xs text-gris-500">Pago simulado: de momento no se cobra nada.</p>
      <button type="button" (click)="clear.emit()" [disabled]="busy() || paying()"
        class="mt-2 flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-gris-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50">
        <svg lucideTrash2 width="16" height="16"></svg> Vaciar carrito
      </button>
    </section>
  `,
})
export class CartSummary {
  totalItems = input(0);
  total = input(0);
  hasIssues = input(false);
  busy = input(false);
  paying = input(false); // el checkout está en curso
  clear = output<void>();
  checkout = output<void>();

  readonly priceText = priceText;
}
