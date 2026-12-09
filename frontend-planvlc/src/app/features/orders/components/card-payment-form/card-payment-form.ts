import { AfterViewInit, Component, DestroyRef, ElementRef, OnDestroy, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { StripeCardElement } from '@stripe/stripe-js';
import { LucideLock, LucideX } from '@lucide/angular';
import { priceText } from '../../../shop/utils/shop.utils';

// Ventana de pago con tarjeta. Solo UI: monta el campo de tarjeta de Stripe que le pasa la página (card),
// enseña el importe, el tiempo que queda y el error, y emite pay o cancel. Cobrar lo hace la página (con StripeService)
@Component({
  selector: 'app-card-payment-form',
  imports: [LucideLock, LucideX],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-noche/60 p-4" (click)="!processing() && cancel.emit()">
      <form (submit)="$event.preventDefault(); secondsLeft() !== 0 && pay.emit()" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-labelledby="pago-titulo"
        class="w-full max-w-md rounded-3xl bg-superficie p-6 shadow-2xl">
        <header class="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 id="pago-titulo" class="text-xl font-bold text-gris-900">Pagar con tarjeta</h2>
            <p class="mt-1 text-sm text-gris-500">Total: <span class="font-semibold text-gris-900">{{ priceText(amount()) }}</span></p>
            @if (secondsLeft() > 0) {
              <p class="mt-1 text-sm font-semibold text-amber-700">Te quedan <span class="font-mono">{{ countdown() }}</span> para pagar</p>
            }
          </div>
          <button type="button" (click)="cancel.emit()" [disabled]="processing()" aria-label="Cerrar" class="rounded-full p-2 text-gris-500 hover:bg-gris-100 disabled:opacity-40">
            <svg lucideX width="18" height="18"></svg>
          </button>
        </header>

        <label class="mb-2 block text-sm font-semibold text-gris-700">Datos de la tarjeta</label>
        <div #cardHost class="rounded-xl border border-gris-200 bg-superficie px-3 py-3.5"></div>
        @if (secondsLeft() === 0) {
          <p class="mt-2 text-sm font-semibold text-red-600" role="alert">Se ha acabado el tiempo para pagar: las plazas se han liberado. Vuelve a añadirlas al carrito</p>
        } @else if (error()) {
          <p class="mt-2 text-sm font-semibold text-red-600" role="alert">{{ error() }}</p>
        }
        <p class="mt-2 text-xs text-gris-500">Modo de prueba: usa la tarjeta 4242 4242 4242 4242, una fecha futura y cualquier CVC.</p>

        <button type="submit" [disabled]="processing() || secondsLeft() === 0"
          class="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-marca-600 px-6 py-3 font-semibold text-white hover:bg-marca-700 disabled:opacity-60">
          <svg lucideLock width="16" height="16"></svg> {{ processing() ? 'Procesando pago…' : 'Pagar ' + priceText(amount()) }}
        </button>
        <p class="mt-3 text-center text-xs text-gris-500">Pago seguro con Stripe. Tus datos de tarjeta no pasan por PlanVLC.</p>
      </form>
    </div>
  `,
})
export class CardPaymentForm implements AfterViewInit, OnDestroy {
  card = input.required<StripeCardElement>();
  amount = input.required<number>();
  expiresAt = input<string | null>(null); // hasta cuándo se guardan las plazas (cuenta atrás)
  processing = input(false);
  error = input<string | null>(null);
  pay = output<void>();
  cancel = output<void>();

  private readonly cardHost = viewChild.required<ElementRef<HTMLElement>>('cardHost');
  readonly priceText = priceText;

  // Cuenta atrás hasta expiresAt (cada segundo). Sin fecha → -1 (no se muestra)
  private readonly now = signal(Date.now());
  readonly secondsLeft = computed(() => {
    const expiresAt = this.expiresAt();
    return expiresAt ? Math.max(0, Math.floor((new Date(expiresAt).getTime() - this.now()) / 1000)) : -1;
  });
  readonly countdown = computed(() => `${Math.floor(this.secondsLeft() / 60)}:${String(this.secondsLeft() % 60).padStart(2, '0')}`);

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngAfterViewInit(): void {
    this.card().mount(this.cardHost().nativeElement);
    this.card().focus();
  }

  ngOnDestroy(): void {
    this.card().destroy();
  }
}
