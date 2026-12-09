import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideLayoutDashboard, LucideLogOut, LucideShoppingBag, LucideShoppingCart, LucideUser } from '@lucide/angular';
import { AuthStore } from '../../core/stores/auth.store';
import { AuthService } from '../../core/services/auth.service';
import { CartStore } from '../../core/stores/cart.store';

// "Mi cuenta" (/perfil y /perfil/compras) dentro de la parte pública (va dentro de ShopLayout):
// cabecera con el avatar y el nombre del usuario, pestañas de la cuenta y cerrar sesión.
// Así un cliente no entra en el panel de administración, que no tiene nada para él
@Component({
  selector: 'app-account-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideUser, LucideShoppingBag, LucideShoppingCart, LucideLogOut, LucideLayoutDashboard],
  template: `
    @if (auth.user(); as user) {
      <div class="border-b border-gris-200 bg-superficie">
        <div class="mx-auto max-w-5xl px-4 pt-10 sm:px-6 lg:px-8">
          <div class="flex flex-wrap items-center gap-5">
            @if (user.avatar) {
              <img [src]="user.avatar" alt="" class="size-20 shrink-0 rounded-full bg-marca-100 object-cover ring-4 ring-marca-100 sm:size-24" />
            } @else {
              <span class="font-display flex size-20 shrink-0 items-center justify-center rounded-full bg-marca-600 text-3xl font-extrabold text-white sm:size-24" aria-hidden="true">{{ auth.initials() }}</span>
            }
            <div class="min-w-0 flex-1">
              <h1 class="truncate text-4xl font-extrabold leading-tight tracking-[-0.03em] text-gris-900 sm:text-5xl">Hola, {{ firstName() }}</h1>
              <p class="mt-1 truncate text-gris-500">{{ user.email }}</p>
            </div>
            <div class="flex gap-2 whitespace-nowrap">
              @if (auth.isAdmin()) {
                <a routerLink="/admin/planes" class="inline-flex items-center gap-2 rounded-full border border-gris-200 px-4 py-2 text-sm font-semibold text-gris-700 hover:border-marca-300 hover:text-marca-700"><svg lucideLayoutDashboard width="16" height="16"></svg> Panel<span class="hidden sm:inline">&nbsp;de administración</span></a>
              }
              <button type="button" (click)="logout()" class="inline-flex items-center gap-2 rounded-full border border-gris-200 px-4 py-2 text-sm font-semibold text-gris-700 hover:border-red-300 hover:text-red-700"><svg lucideLogOut width="16" height="16"></svg> Cerrar sesión</button>
            </div>
          </div>

          <!-- Pestañas de la cuenta: la activa lleva una raya violeta debajo -->
          <nav class="-mb-px mt-8 flex gap-6 overflow-x-auto text-sm font-semibold [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Mi cuenta">
            <a routerLink="/perfil" routerLinkActive="!border-marca-600 !text-gris-900" [routerLinkActiveOptions]="{ exact: true }" class="flex shrink-0 items-center gap-2 border-b-2 border-transparent pb-3 text-gris-500 hover:text-gris-900"><svg lucideUser width="17" height="17"></svg> Mis datos</a>
            <a routerLink="/perfil/compras" routerLinkActive="!border-marca-600 !text-gris-900" class="flex shrink-0 items-center gap-2 border-b-2 border-transparent pb-3 text-gris-500 hover:text-gris-900"><svg lucideShoppingBag width="17" height="17"></svg> Mis compras</a>
            @if (!auth.isAdmin()) {
            <a routerLink="/carrito" class="flex shrink-0 items-center gap-2 border-b-2 border-transparent pb-3 text-gris-500 hover:text-gris-900"><svg lucideShoppingCart width="17" height="17"></svg> Carrito
              @if (cart.totalItems()) {<span class="rounded-full bg-marca-600 px-1.5 text-xs text-white">{{ cart.totalItems() }}</span>}
            </a>
            }
          </nav>
        </div>
      </div>
    }
    <router-outlet />
  `,
})
export class AccountLayout {
  readonly auth = inject(AuthStore);
  readonly cart = inject(CartStore);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  firstName(): string {
    return this.auth.user()?.name.split(' ')[0] ?? '';
  }

  async logout(): Promise<void> {
    await this.authService.logout();
    await this.router.navigate(['/']);
  }
}
