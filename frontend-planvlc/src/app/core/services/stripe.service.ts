import { Injectable } from '@angular/core';
import { Stripe, StripeCardElement, loadStripe } from '@stripe/stripe-js';
import { environment } from '../../../environments/environment';

// Solo habla con Stripe.js (la tarjeta nunca pasa por nuestro backend). Usa la clave pública del environment
@Injectable({ providedIn: 'root' })
export class StripeService {
  private stripe: Promise<Stripe | null> | null = null;

  private load(): Promise<Stripe | null> {
    this.stripe ??= loadStripe(environment.stripePublishableKey, { locale: 'es' });
    return this.stripe;
  }

  // Campo de tarjeta de Stripe (número, caducidad y CVC). Lo monta el formulario de pago
  async createCardElement(): Promise<StripeCardElement> {
    const stripe = await this.load();
    if (!stripe) throw new Error('No se ha podido cargar Stripe. Comprueba tu conexión');
    const color = getComputedStyle(document.body).color; // mismo color de texto que la página (claro u oscuro)
    return stripe.elements().create('card', { hidePostalCode: true, style: { base: { color, fontSize: '16px', '::placeholder': { color: '#9ca3af' } } } });
  }

  // Cobra la tarjeta con el client_secret del PaymentIntent. Devuelve el mensaje de error de Stripe (tarjeta
  // rechazada, sin fondos...) o null si el pago se ha completado
  async confirmCardPayment(clientSecret: string, card: StripeCardElement): Promise<string | null> {
    const stripe = await this.load();
    if (!stripe) return 'No se ha podido cargar Stripe. Comprueba tu conexión';
    const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, { payment_method: { card } });
    // Si ya estaba cobrado (p. ej. se pagó y se recargó la página) no es un error: falta confirmarlo en el backend
    if (error) return error.payment_intent?.status === 'succeeded' ? null : (error.message ?? 'El pago no se ha completado');
    return paymentIntent?.status === 'succeeded' ? null : 'El pago no se ha completado';
  }
}
