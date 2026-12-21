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
      { path: '', pathMatch: 'full', title: 'NaviPort | Inicio', data: { seccion: 'resumen' }, loadComponent },
      { path: 'envios', title: 'NaviPort | Envíos', data: { seccion: 'envios' }, loadComponent },
      { path: 'envios/:id', title: 'NaviPort | Detalle del envío', data: { seccion: 'detalle' }, loadComponent },
      { path: 'notificaciones', title: 'NaviPort | Avisos', data: { seccion: 'notificaciones' }, loadComponent },
      {
        path: 'cotizaciones', title: 'NaviPort | Cotizaciones', data: { quoteRole: 'cliente' },
        loadComponent: () => import('./cotizaciones/cliente-cotizaciones.page').then(m => m.ClienteCotizacionesPage),
      },
      {
        path: 'soporte', title: 'NaviPort | Ayuda',
        loadComponent: () => import('./soporte/cliente-soporte.page').then(m => m.ClienteSoportePage),
      },
      {
        path: 'perfil', title: 'NaviPort | Mi perfil',
        loadComponent: () => import('../shared/perfil/profile.page').then(m => m.ProfilePage),
      },
    ],
  },
];
