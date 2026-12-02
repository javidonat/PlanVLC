import { Routes } from '@angular/router';

// Mis compras (/perfil/compras, cualquier usuario con sesión)
export const MY_ORDERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Mis compras · PlanVLC',
    loadComponent: () => import('./pages/my-orders-page/my-orders-page').then(m => m.MyOrdersPage),
  },
];

// Gestión de pedidos (/admin/pedidos, solo admin): pedidos con sus líneas, pago y reservas
export const ORDER_MANAGEMENT_ROUTES: Routes = [
  {
    path: '',
    title: 'Pedidos · PlanVLC',
    loadComponent: () => import('./pages/order-management-page/order-management-page').then(m => m.OrderManagementPage),
  },
];

// Reservas (/admin/reservas, solo admin): listado de reservas con su estado
export const BOOKING_MANAGEMENT_ROUTES: Routes = [
  {
    path: '',
    title: 'Reservas · PlanVLC',
    loadComponent: () => import('./pages/booking-management-page/booking-management-page').then(m => m.BookingManagementPage),
  },
];
