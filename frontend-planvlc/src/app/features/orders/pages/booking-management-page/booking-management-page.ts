import { Component, OnInit, inject, signal } from '@angular/core';
import { BOOKING_STATUS_LABELS, BookingListItem, BookingStatus } from '../../../../core/models/order.model';
import { EMPTY_PAGINATION, Pagination } from '../../../../core/models/api.model';
import { OrdersService } from '../../../../core/services/orders.service';
import { apiError } from '../../../../core/interceptors/error.interceptor';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { Pagination as PaginationControl } from '../../../../shared/components/pagination/pagination';
import { priceText, sessionTimeText } from '../../../shop/utils/shop.utils';

// Reservas (/admin/reservas, solo admin): todas las reservas (entradas) con quién, qué plan, qué fecha
// y su estado (pendiente de pago, confirmada, caducada...). Se puede filtrar por estado
@Component({
  selector: 'app-booking-management-page',
  imports: [SkeletonLoader, ErrorState, EmptyState, PaginationControl],
  template: `
    <section class="mx-auto max-w-5xl px-4 py-9 sm:px-6 lg:px-8">
      <header class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="mb-1 text-sm font-semibold text-marca-600">Panel de administración</p>
          <h1 class="text-3xl font-bold tracking-tight text-gris-900">Reservas</h1>
          <p class="mt-2 text-gris-500">Entradas reservadas por los usuarios y su estado.</p>
        </div>
        <label class="flex items-center gap-2 text-sm font-semibold text-gris-700">
          Estado
          <select [value]="status()" (change)="onStatus($any($event.target).value)"
            class="rounded-xl border border-gris-200 bg-superficie px-3 py-2 text-sm text-gris-900">
            <option value="">Todas</option>
            @for (option of statusOptions; track option.value) {
              <option [value]="option.value">{{ option.label }}</option>
            }
          </select>
        </label>
      </header>

      @if (loading()) {
        <app-skeleton-loader [count]="4" label="Cargando reservas" />
      } @else if (error(); as message) {
        <app-error-state [message]="message" (retry)="load(pagination().page)" />
      } @else if (!bookings().length) {
        <app-empty-state message="No hay reservas." />
      } @else {
        <p class="mb-3 text-sm text-gris-500">{{ pagination().total }} {{ pagination().total === 1 ? 'reserva' : 'reservas' }}</p>
        <div class="overflow-x-auto rounded-2xl border border-gris-200 bg-superficie">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-gris-200 text-xs uppercase text-gris-500">
              <tr>
                <th class="px-4 py-3">Código</th>
                <th class="px-4 py-3">Usuario</th>
                <th class="px-4 py-3">Plan y fecha</th>
                <th class="px-4 py-3 text-right">Entradas</th>
                <th class="px-4 py-3 text-right">Importe</th>
                <th class="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gris-100">
              @for (booking of bookings(); track booking._id) {
                <tr>
                  <td class="px-4 py-3 font-mono text-xs font-semibold text-marca-700">{{ booking.code }}</td>
                  <td class="px-4 py-3">
                    <p class="font-semibold text-gris-900">{{ booking.userId?.name ?? '—' }}</p>
                    <p class="text-xs text-gris-500">{{ booking.userId?.email }}</p>
                  </td>
                  <td class="px-4 py-3">
                    <p class="font-semibold text-gris-900">{{ booking.planId?.title ?? 'Plan eliminado' }}</p>
                    @if (booking.sessionId) {
                      <p class="text-xs text-gris-500">{{ dateText(booking.sessionId.startDateTime) }}</p>
                    }
                  </td>
                  <td class="px-4 py-3 text-right">{{ booking.quantity }}</td>
                  <td class="px-4 py-3 text-right font-semibold">{{ priceText(booking.amount) }}</td>
                  <td class="px-4 py-3">
                    <span class="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
                      [class]="booking.status === 'confirmed' ? 'bg-emerald-50 text-emerald-700' : booking.status === 'pending_payment' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'">
                      {{ statusLabels[booking.status] }}
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [page]="pagination().page" [totalPages]="pagination().totalPages" (pageChange)="load($event)" />
      }
    </section>
  `,
})
export class BookingManagementPage implements OnInit {
  private readonly service = inject(OrdersService);

  readonly bookings = signal<BookingListItem[]>([]);
  readonly pagination = signal<Pagination>(EMPTY_PAGINATION);
  readonly status = signal<BookingStatus | ''>('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly statusLabels = BOOKING_STATUS_LABELS;
  readonly statusOptions = (Object.keys(BOOKING_STATUS_LABELS) as BookingStatus[]).map(value => ({ value, label: BOOKING_STATUS_LABELS[value] }));
  readonly priceText = priceText;

  ngOnInit(): void {
    void this.load(1);
  }

  onStatus(status: BookingStatus | ''): void {
    this.status.set(status);
    void this.load(1);
  }

  dateText(iso: string): string {
    return sessionTimeText({ startDateTime: iso, endDateTime: null });
  }

  async load(page: number): Promise<void> {
    try {
      this.loading.set(true);
      this.error.set(null);
      const res = await this.service.getBookings(page, this.status());
      this.bookings.set(res.data);
      this.pagination.set({ total: res.total, page: res.page, limit: res.limit, totalPages: res.totalPages });
    } catch (error) {
      this.error.set(apiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
