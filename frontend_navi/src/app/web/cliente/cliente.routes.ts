import { Routes } from '@angular/router';
import { requireWebRole } from '../acceso/web-role.guard';

export const requireClient = requireWebRole('cliente');

const loadComponent = () => import('./cliente.page').then((m) => m.ClientePage);

export const clienteRoutes: Routes = [
  {
    path: '',
    canActivateChild: [requireClient],
    loadComponent: () => import('./portal-cliente-shell.component').then((m) => m.PortalClienteShellComponent),
    children: [
      { path: '', pathMatch: 'full', title: 'NaviPort | Mi resumen', data: { seccion: 'resumen' }, loadComponent },
      { path: 'envios', title: 'NaviPort | Mis envíos', data: { seccion: 'envios' }, loadComponent },
      { path: 'envios/:id', title: 'NaviPort | Detalle del envío', data: { seccion: 'detalle' }, loadComponent },
      { path: 'notificaciones', title: 'NaviPort | Notificaciones', data: { seccion: 'notificaciones' }, loadComponent },
      {
        path: 'cotizaciones', title: 'NaviPort | Mis cotizaciones', data: { quoteRole: 'cliente' },
        loadComponent: () => import('../shared/cotizaciones/quotes.page').then(m => m.QuotesPage),
      },
      {
        path: 'soporte', title: 'NaviPort | Soporte',
        loadComponent: () => import('./soporte/cliente-soporte.page').then(m => m.ClienteSoportePage),
      },
      {
        path: 'perfil', title: 'NaviPort | Mi perfil',
        loadComponent: () => import('../shared/perfil/profile.page').then(m => m.ProfilePage),
      },
    ],
  },
];
