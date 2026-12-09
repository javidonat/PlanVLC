import { Routes } from '@angular/router';
import { MainLayout } from './layouts/main-layout/main-layout';
import { ShopLayout } from './layouts/shop-layout/shop-layout';
import { AccountLayout } from './layouts/account-layout/account-layout';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { userGuard } from './core/guards/user.guard';
import { guestGuard } from './core/guards/guest.guard';

// La parte pública (home, shop y detalle) no pide sesión.
// canActivate: authGuard protege el perfil, el carrito y el panel (hay que estar logueado)
// y adminGuard las secciones de administración (solo rol admin)
export const routes: Routes = [
  // Login (clientes y admin) y registro (clientes): solo sin sesión iniciada (guestGuard)
  { path: 'login', title: 'Iniciar sesión · PlanVLC', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/login-page/login-page').then(m => m.LoginPage) },
  { path: 'registro', title: 'Crear cuenta · PlanVLC', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/register-page/register-page').then(m => m.RegisterPage) },
  // Carrito: con el layout de la tienda, solo con sesión iniciada y rol user (el admin no compra)
  { path: 'carrito', component: ShopLayout, canActivate: [authGuard, userGuard], loadChildren: () => import('./features/cart/cart.routes').then(m => m.CART_ROUTES) },
  // Mi cuenta (perfil y compras): dentro de la parte pública, no del panel, para cualquier usuario con sesión
  {
    path: 'perfil', component: ShopLayout, canActivate: [authGuard], children: [
      {
        path: '', component: AccountLayout, children: [
          { path: 'compras', loadChildren: () => import('./features/orders/orders.routes').then(m => m.MY_ORDERS_ROUTES) },
          { path: '', loadChildren: () => import('./features/profile/profile.routes').then(m => m.PROFILE_ROUTES) },
        ],
      },
    ],
  },
  // Tienda pública: / (home), /planes (shop) y /planes/:slug (detalle)
  { path: '', component: ShopLayout, loadChildren: () => import('./features/shop/shop.routes').then(m => m.SHOP_ROUTES) },
  {
    path: '', component: MainLayout, canActivate: [authGuard], children: [
      { path: 'admin/planes', canActivate: [adminGuard], loadChildren: () => import('./features/plans/plans.routes').then(m => m.PLANS_ROUTES) },
      { path: 'admin/sesiones', canActivate: [adminGuard], loadChildren: () => import('./features/sessions/sessions.routes').then(m => m.SESSIONS_ROUTES) },
      { path: 'admin/lugares', canActivate: [adminGuard], loadChildren: () => import('./features/venues/venues.routes').then(m => m.VENUES_ROUTES) },
      { path: 'admin/organizadores', canActivate: [adminGuard], loadChildren: () => import('./features/organizers/organizers.routes').then(m => m.ORGANIZERS_ROUTES) },
      { path: 'admin/pedidos', canActivate: [adminGuard], loadChildren: () => import('./features/orders/orders.routes').then(m => m.ORDER_MANAGEMENT_ROUTES) },
      { path: 'admin/reservas', canActivate: [adminGuard], loadChildren: () => import('./features/orders/orders.routes').then(m => m.BOOKING_MANAGEMENT_ROUTES) },
      { path: 'admin/opiniones', canActivate: [adminGuard], loadChildren: () => import('./features/reviews/reviews.routes').then(m => m.REVIEWS_ROUTES) },
      { path: 'admin/categorias', canActivate: [adminGuard], loadChildren: () => import('./features/categories/categories.routes').then(m => m.CATEGORIES_ROUTES) },
      { path: 'admin/usuarios', canActivate: [adminGuard], loadChildren: () => import('./features/users/users.routes').then(m => m.USERS_ROUTES) },
      { path: 'admin/perfiles', canActivate: [adminGuard], loadChildren: () => import('./features/profiles/profiles.routes').then(m => m.PROFILES_ROUTES) },
      { path: 'admin/roles', canActivate: [adminGuard], loadChildren: () => import('./features/roles/roles.routes').then(m => m.ROLES_ROUTES) },
    ],
  },
  // Cualquier otra dirección: página 404 (pública, con el layout de la tienda)
  {
    path: '', component: ShopLayout, children: [
      { path: '**', title: 'Página no encontrada · PlanVLC', loadComponent: () => import('./features/not-found/pages/not-found-page/not-found-page').then(m => m.NotFoundPage) },
    ],
  },
];
