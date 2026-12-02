import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideBuilding2, LucideCalendarCheck, LucideCalendarDays, LucideIdCard, LucideMapPin, LucideMessageSquare, LucideReceipt, LucideShieldCheck, LucideShoppingBag, LucideTags, LucideTicket, LucideUser, LucideUsers } from '@lucide/angular';
import { Navbar } from '../../shared/components/navbar/navbar';
import { Loader } from '../../shared/components/loader/loader';
import { AuthStore } from '../../core/stores/auth.store';

// Navbar lateral: una entrada por cada sección del panel.
// En escritorio el menú es una columna blanca fija a la izquierda (con el logo arriba);
// en móvil pasa a ser una fila de pestañas debajo de la barra superior.
@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideTicket, LucideCalendarDays, LucideMapPin, LucideBuilding2, LucideTags, LucideMessageSquare, LucideUsers, LucideIdCard, LucideShieldCheck, LucideUser, LucideShoppingBag, LucideReceipt, LucideCalendarCheck, Navbar, Loader],
  template: `
    <app-navbar /><app-loader />
    <aside class="sticky top-16 z-30 flex flex-col border-b border-gris-200 bg-superficie md:fixed md:inset-y-0 md:left-0 md:top-0 md:w-64 md:border-b-0 md:border-r">
      <a routerLink="/" class="hidden h-16 shrink-0 items-center gap-2 px-6 font-display text-2xl font-extrabold text-gris-900 md:flex" aria-label="PlanVLC, ir al inicio">
        <span class="flex h-9 w-9 items-center justify-center rounded-full bg-marca-600 text-white" aria-hidden="true"><svg lucideMapPin width="18" height="18"></svg></span>
        <span>PlanVLC</span>
      </a>
      <nav class="flex gap-1 overflow-x-auto px-3 py-2 md:flex-1 md:flex-col md:overflow-y-auto md:px-4 md:pb-4 md:pt-0" aria-label="Navegación lateral">
        <!-- Mi cuenta: estas páginas están en la parte pública (AccountLayout); desde aquí se sale del panel -->
        <p class="menu-titulo hidden md:block">Mi cuenta</p>
        <a routerLink="/perfil" routerLinkActive="activo" [routerLinkActiveOptions]="{ exact: true }" class="menu-link"><svg lucideUser width="18" height="18"></svg> Mi perfil</a>
        <a routerLink="/perfil/compras" routerLinkActive="activo" class="menu-link"><svg lucideShoppingBag width="18" height="18"></svg> Mis compras</a>
        <!-- Las secciones del panel solo las ve un admin (adminGuard protege además las rutas) -->
        @if (auth.isAdmin()) {
        <p class="menu-titulo hidden md:block">Contenido</p>
        <a routerLink="/admin/planes" routerLinkActive="activo" class="menu-link"><svg lucideTicket width="18" height="18"></svg> Planes</a>
        <a routerLink="/admin/sesiones" routerLinkActive="activo" class="menu-link"><svg lucideCalendarDays width="18" height="18"></svg> Sesiones</a>
        <a routerLink="/admin/lugares" routerLinkActive="activo" class="menu-link"><svg lucideMapPin width="18" height="18"></svg> Lugares</a>
        <a routerLink="/admin/organizadores" routerLinkActive="activo" class="menu-link"><svg lucideBuilding2 width="18" height="18"></svg> Organizadores</a>
        <a routerLink="/admin/categorias" routerLinkActive="activo" class="menu-link"><svg lucideTags width="18" height="18"></svg> Categorías</a>
        <a routerLink="/admin/opiniones" routerLinkActive="activo" class="menu-link"><svg lucideMessageSquare width="18" height="18"></svg> Opiniones</a>
        <p class="menu-titulo hidden md:block">Ventas</p>
        <a routerLink="/admin/pedidos" routerLinkActive="activo" class="menu-link"><svg lucideReceipt width="18" height="18"></svg> Pedidos</a>
        <a routerLink="/admin/reservas" routerLinkActive="activo" class="menu-link"><svg lucideCalendarCheck width="18" height="18"></svg> Reservas</a>
        <p class="menu-titulo hidden md:block">Acceso</p>
        <a routerLink="/admin/usuarios" routerLinkActive="activo" class="menu-link"><svg lucideUsers width="18" height="18"></svg> Usuarios</a>
        <a routerLink="/admin/perfiles" routerLinkActive="activo" class="menu-link"><svg lucideIdCard width="18" height="18"></svg> Perfiles</a>
        <a routerLink="/admin/roles" routerLinkActive="activo" class="menu-link"><svg lucideShieldCheck width="18" height="18"></svg> Roles</a>
        }
      </nav>
      <p class="hidden border-t border-gris-200 px-6 py-4 text-xs text-gris-400 md:block">PlanVLC · Panel de administración</p>
    </aside>
    <div class="flex min-h-[calc(100vh-4rem)] min-w-0 flex-col md:ml-64">
      <main class="min-w-0 flex-1"><router-outlet /></main>
      <footer class="border-t border-gris-200 py-6 text-center text-sm text-gris-500">PlanVLC · Planes y eventos en Valencia</footer>
    </div>
  `,
})
export class MainLayout {
  readonly auth = inject(AuthStore);
}
