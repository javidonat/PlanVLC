import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Order } from '../../../../core/models/order.model';
import { EMPTY_PAGINATION, Pagination } from '../../../../core/models/api.model';
import { OrdersService } from '../../../../core/services/orders.service';
import { apiError } from '../../../../core/interceptors/error.interceptor';
import { SkeletonLoader } from '../../../../shared/components/skeleton-loader/skeleton-loader';
import { ErrorState } from '../../../../shared/components/error-state/error-state';
import { Pagination as PaginationControl } from '../../../../shared/components/pagination/pagination';
import { OrderCard } from '../../components/order-card/order-card';

// Mis compras (/perfil/compras): los pedidos del usuario de la sesión, los más nuevos primero,
// con sus entradas (código de cada reserva) y el pago
@Component({
  selector: 'app-my-orders-page',
  imports: [RouterLink, SkeletonLoader, ErrorState, PaginationControl, OrderCard],
  template: `
    <section class="mx-auto max-w-4xl px-4 py-9 sm:px-6">
      <header class="mb-7">
        <p class="text-sm font-semibold text-marca-600">Mi cuenta</p>
        <h1 class="mt-2 text-3xl font-bold text-gris-900">Mis compras</h1>
      </header>

      @if (loading()) {
        <app-skeleton-loader [count]="3" label="Cargando compras" />
      } @else if (error(); as message) {
        <app-error-state [message]="message" (retry)="load(pagination().page)" />
      } @else if (!orders().length) {
        <div class="rounded-2xl border border-dashed border-gris-300 bg-superficie px-6 py-14 text-center">
          <p class="text-lg font-bold text-gris-900">Todavía no has comprado nada</p>
          <a routerLink="/planes" class="mt-5 inline-block rounded-full bg-marca-600 px-6 py-3 font-semibold text-white hover:bg-marca-700">Ver planes</a>
        </div>
      } @else {
        <div class="space-y-4">
          @for (order of orders(); track order._id) {
            <app-order-card [order]="order" />
          }
        </div>
        <app-pagination [page]="pagination().page" [totalPages]="pagination().totalPages" (pageChange)="load($event)" />
      }
    </section>
  `,
})
export class MyOrdersPage implements OnInit {
  private readonly service = inject(OrdersService);

  readonly orders = signal<Order[]>([]);
  readonly pagination = signal<Pagination>(EMPTY_PAGINATION);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load(1);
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
}
