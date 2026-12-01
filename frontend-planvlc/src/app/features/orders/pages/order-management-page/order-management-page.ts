import { Component, OnInit, inject, signal } from '@angular/core';
import { ORDER_STATUS_LABELS, Order, OrderStatus } from '../../../../core/models/order.model';
import { EMPTY_PAGINATION, Pagination } from '../../../../core/models/api.model';
import { OrdersService } from '../../../../core/services/orders.service';
import { apiError } from '../../../../core/interceptors/error.interceptor';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { Pagination as PaginationControl } from '../../../../shared/components/pagination/pagination';
import { OrderCard } from '../../components/order-card/order-card';

// Gestión de pedidos (/admin/pedidos, solo admin): todos los pedidos con quién los ha comprado,
// sus líneas, el pago y las reservas (entradas). Se puede filtrar por estado del pedido
@Component({
  selector: 'app-order-management-page',
  imports: [SkeletonLoader, ErrorState, EmptyState, PaginationControl, OrderCard],
  template: `
    <section class="mx-auto max-w-5xl px-4 py-9 sm:px-6 lg:px-8">
      <header class="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="mb-1 text-sm font-semibold text-marca-600">Panel de administración</p>
          <h1 class="text-3xl font-bold tracking-tight text-gris-900">Pedidos</h1>
          <p class="mt-2 text-gris-500">Compras de los usuarios con su pago y sus entradas.</p>
        </div>
        <label class="flex items-center gap-2 text-sm font-semibold text-gris-700">
          Estado
          <select [value]="status()" (change)="onStatus($any($event.target).value)"
            class="rounded-xl border border-gris-200 bg-superficie px-3 py-2 text-sm text-gris-900">
            <option value="">Todos</option>
            @for (option of statusOptions; track option.value) {
              <option [value]="option.value">{{ option.label }}</option>
            }
          </select>
        </label>
      </header>

      @if (loading()) {
        <app-skeleton-loader [count]="4" label="Cargando pedidos" />
      } @else if (error(); as message) {
        <app-error-state [message]="message" (retry)="load(pagination().page)" />
      } @else if (!orders().length) {
        <app-empty-state message="No hay pedidos." />
      } @else {
        <p class="mb-3 text-sm text-gris-500">{{ pagination().total }} {{ pagination().total === 1 ? 'pedido' : 'pedidos' }}</p>
        <div class="space-y-4">
          @for (order of orders(); track order._id) {
            <app-order-card [order]="order" [showUser]="true" />
          }
        </div>
        <app-pagination [page]="pagination().page" [totalPages]="pagination().totalPages" (pageChange)="load($event)" />
      }
    </section>
  `,
})
export class OrderManagementPage implements OnInit {
  private readonly service = inject(OrdersService);

  readonly orders = signal<Order[]>([]);
  readonly pagination = signal<Pagination>(EMPTY_PAGINATION);
  readonly status = signal<OrderStatus | ''>('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly statusOptions = (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map(value => ({ value, label: ORDER_STATUS_LABELS[value] }));

  ngOnInit(): void {
    void this.load(1);
  }

  onStatus(status: OrderStatus | ''): void {
    this.status.set(status);
    void this.load(1);
  }

  async load(page: number): Promise<void> {
    try {
      this.loading.set(true);
      this.error.set(null);
      const res = await this.service.getAll(page, this.status());
      this.orders.set(res.data);
      this.pagination.set({ total: res.total, page: res.page, limit: res.limit, totalPages: res.totalPages });
    } catch (error) {
      this.error.set(apiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }
}
