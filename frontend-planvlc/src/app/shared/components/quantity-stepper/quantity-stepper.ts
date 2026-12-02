import { Component, input, output } from '@angular/core';
import { LucideMinus, LucidePlus } from '@lucide/angular';

// Selector de cantidad (– 2 +). El número también se puede escribir (se aplica al salir del campo o con Enter
// y se ajusta entre min y max). Solo UI: emite la cantidad nueva; qué hacer con ella lo decide el padre
@Component({
  selector: 'app-quantity-stepper',
  imports: [LucideMinus, LucidePlus],
  template: `
    <div class="inline-flex items-center rounded-full border border-gris-200 bg-superficie" role="group" [attr.aria-label]="label()">
      <button type="button" (click)="change(value() - 1)" [disabled]="disabled() || value() <= min()" aria-label="Quitar una"
        class="flex size-9 items-center justify-center rounded-full text-gris-700 transition hover:bg-gris-100 disabled:cursor-not-allowed disabled:opacity-40">
        <svg lucideMinus width="16" height="16"></svg>
      </button>
      <input type="number" inputmode="numeric" [min]="min()" [max]="max()" [value]="value()" [disabled]="disabled()"
        (change)="typed($any($event.target))" (keydown.enter)="$any($event.target).blur()" [attr.aria-label]="label()"
        class="w-10 [appearance:textfield] bg-transparent text-center font-semibold tabular-nums text-gris-900 outline-none focus:rounded focus:ring-2 focus:ring-marca-300 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
      <button type="button" (click)="change(value() + 1)" [disabled]="disabled() || value() >= max()" aria-label="Añadir una"
        class="flex size-9 items-center justify-center rounded-full text-gris-700 transition hover:bg-gris-100 disabled:cursor-not-allowed disabled:opacity-40">
        <svg lucidePlus width="16" height="16"></svg>
      </button>
    </div>
  `,
})
export class QuantityStepper {
  value = input.required<number>();
  min = input(1);
  max = input(10);
  disabled = input(false);
  label = input('Cantidad');
  valueChange = output<number>();

  // Lo escrito a mano: entero entre min y max. Si no es un número, vuelve al valor que había
  typed(field: HTMLInputElement): void {
    const number = Math.trunc(Number(field.value));
    const value = field.value.trim() === '' || Number.isNaN(number) ? this.value() : Math.min(this.max(), Math.max(this.min(), number));
    field.value = String(value);
    if (value !== this.value()) this.valueChange.emit(value);
  }

  change(value: number): void {
    if (value < this.min() || value > this.max()) return;
    this.valueChange.emit(value);
  }
}
