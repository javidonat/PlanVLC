import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '../stores/auth.store';
import { AlertService } from '../services/alert.service';

// canActivate: solo para el rol user (los que compran). Sin sesión → login; el admin no compra → aviso y a la tienda
export const userGuard: CanActivateFn = () => {
  const store = inject(AuthStore);
  const router = inject(Router);
  if (!store.isAuthenticated()) return router.createUrlTree(['/login']);
  if (!store.isAdmin()) return true;
  inject(AlertService).error('El administrador no puede comprar. Entra con una cuenta de usuario.');
  return router.createUrlTree(['/']);
};
