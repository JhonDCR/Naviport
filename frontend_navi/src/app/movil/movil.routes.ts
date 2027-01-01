import { Routes } from '@angular/router';
import {
  redirectClientToWebOnDesktop,
  redirectIntroToWebOnDesktop,
  requireMobileClient,
  requireMobileOperator,
} from '../core/mobile-auth.guard';

export const movilRoutes: Routes = [
  {
    path: 'introduccion',
    canActivate: [redirectIntroToWebOnDesktop],
    loadComponent: () =>
      import('./introduccion/introduccion.page').then((m) => m.IntroduccionPage),
  },
  {
    path: 'login',
    loadComponent: () => import('../login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'cliente',
    // En escritorio (o con ?vista=web) el Cliente va a su portal web; el guard de vista va primero.
    canActivate: [redirectClientToWebOnDesktop, requireMobileClient],
    canActivateChild: [requireMobileClient],
    loadComponent: () =>
      import('./cliente/cliente-shell.component').then((m) => m.ClienteShellComponent),
    children: [
      {
        path: 'inicio',
        loadComponent: () =>
          import('./cliente/inicio/inicio-cliente.page').then((m) => m.InicioClientePage),
      },
      {
        path: 'seguimiento',
        loadComponent: () =>
          import('./cliente/seguimiento/seguimiento.page').then((m) => m.SeguimientoPage),
      },
      {
        path: 'cotizaciones',
        title: 'NaviPort | Cotizaciones de flete',
        loadComponent: () =>
          import('./cliente/cotizaciones/cotizaciones-cliente.page').then(
            (m) => m.CotizacionesClientePage,
          ),
      },
      {
        path: 'alertas',
        data: { rol: 'cliente' },
        loadComponent: () => import('./alertas/alertas.page').then((m) => m.AlertasPage),
      },
      {
        path: 'consultas',
        data: { rol: 'cliente' },
        loadComponent: () => import('./cliente/consultas/consultas.page').then((m) => m.ConsultasPage),
      },
      {
        path: 'consultas/:id',
        data: { rol: 'cliente' },
        loadComponent: () => import('./cliente/consultas/conversacion.page').then((m) => m.ConversacionPage),
      },
      {
        path: 'detalle/:id',
        loadComponent: () =>
          import('./cliente/detalle-pedido/detalle-pedido.page').then(
            (m) => m.DetallePedidoPage,
          ),
      },
      {
        path: 'perfil',
        loadComponent: () =>
          import('./cliente/perfil/perfil-cliente.page').then((m) => m.PerfilClientePage),
      },
      {
        path: '',
        redirectTo: 'inicio',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'operador',
    canActivate: [requireMobileOperator],
    canActivateChild: [requireMobileOperator],
    loadComponent: () =>
      import('./operador/operador-shell.component').then((m) => m.OperadorShellComponent),
    children: [
      {
        path: 'inicio',
        loadComponent: () =>
          import('./operador/inicio-empleado/inicio-empleado.page').then(
            (m) => m.InicioEmpleadoPage,
          ),
      },
      {
        path: 'alertas',
        data: { rol: 'operador' },
        loadComponent: () => import('./alertas/alertas.page').then((m) => m.AlertasPage),
      },
      {
        path: 'consultas',
        data: { rol: 'operador' },
        loadComponent: () => import('./cliente/consultas/consultas.page').then((m) => m.ConsultasPage),
      },
      {
        path: 'consultas/:id',
        data: { rol: 'operador' },
        loadComponent: () => import('./cliente/consultas/conversacion.page').then((m) => m.ConversacionPage),
      },
      {
        path: 'revision',
        loadComponent: () => import('./operador/revision/revision.page').then((m) => m.RevisionPage),
      },
      {
        path: 'escaner',
        loadComponent: () =>
          import('./operador/scan-camara/scan-camara.page').then((m) => m.ScanCamaraPage),
      },
      {
        path: 'estadisticas',
        loadComponent: () =>
          import('./operador/estadisticas/estadisticas-operador.page').then(
            (m) => m.EstadisticasOperadorPage,
          ),
      },
      {
        path: 'perfil',
        loadComponent: () =>
          import('./operador/perfil-empleado/perfil-empleado.page').then(
            (m) => m.PerfilEmpleadoPage,
          ),
      },
      {
        path: '',
        redirectTo: 'inicio',
        pathMatch: 'full',
      },
    ],
  },
];
