import type { ConstructorPanelesPage } from './web/admin/constructor-paneles/constructor-paneles.page';
import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { environment } from '../environments/environment';
import { movilRoutes } from './movil/movil.routes';
import { requireManager } from './web/gerente/gerente.guard';
import { requireAdmin } from './web/admin/admin.guard';

export const isNative = Capacitor.isNativePlatform();
const redirectToStart = isNative ? '/introduccion' : '/servicios';

async function withNaviIcons<T>(view: Promise<T>): Promise<T> {
  const [result, { registerNaviIcons }] = await Promise.all([view, import('./shared/icons')]);
  registerNaviIcons();
  return result;
}

const accessRoutes: Routes = isNative
  ? movilRoutes
  : [
      {
        path: 'login',
        redirectTo: ({ queryParams }) => {
          const destino = typeof queryParams['destino'] === 'string' && queryParams['destino']
            ? queryParams['destino']
            : undefined;
          return inject(Router).createUrlTree(['/servicios'], {
            queryParams: destino ? { acceso: 'login', destino } : { acceso: 'login' },
          });
        },
        pathMatch: 'full',
      },
    ];

const mobilePreviewRoutes: Routes = !isNative && !environment.production
  ? [
      ...movilRoutes.filter((route) => route.path !== 'login'),
      {
        path: 'login-movil',
        loadComponent: () => import('./login/login.page').then((m) => m.LoginPage),
      },
    ]
  : [];

export const routes: Routes = [
  {
    path: 'servicios',
    title: 'NaviPort | Seguimiento de embarques',
    loadComponent: () => import('./web/servicios/servicios.page').then((m) => m.ServiciosPage),
  },
  ...accessRoutes,
  ...mobilePreviewRoutes,
  ...(!isNative ? [
    ...[
      ['rutas-maritimas', 'Rutas marítimas'],
      ['seguimiento-maritimo', 'Seguimiento de embarques'],
      ['preparar-embarque', 'Cómo preparar la carga'],
      ['operacion-de-flota', 'Operación de flota'],
    ].map(([path, title]) => ({
      path,
      title: `NaviPort | ${title}`,
      data: { seccion: path },
      loadComponent: () => import('./web/referencia/guia.page').then((m) => m.GuiaPage),
    })),
    {
      path: 'contenedores',
      title: 'NaviPort | Contenedores y dimensiones',
      loadComponent: () => import('./web/referencia/contenedores.page').then((m) => m.ContenedoresPage),
    },
    {
      path: 'privacidad',
      title: 'NaviPort | Aviso de privacidad',
      loadComponent: () => import('./web/referencia/privacidad.page').then((m) => m.PrivacidadPage),
    },
    {
      path: 'portal-cliente',
      loadChildren: () => import('./web/cliente/cliente.routes').then((m) => m.clienteRoutes),
    },
  ] : []),
  {
    path: 'gerente',
    canActivateChild: [requireManager],
    loadComponent: () =>
      withNaviIcons(import('./web/gerente/gerente-shell.component').then((m) => m.GerenteShellComponent)),
    children: [
      {
        path: 'dashboard',
        title: 'NaviPort | Paneles de gerencia',
        loadComponent: () =>
          import('./web/gerente/paneles/gerente-paneles.page').then(
            (m) => m.GerentePanelesPage,
          ),
      },
      {
        path: 'resumen-operativo',
        title: 'NaviPort | Resumen operativo',
        loadComponent: () =>
          import('./web/gerente/resumen/gerente-resumen.page').then(
            (m) => m.GerenteResumenPage,
          ),
      },
      {
        path: 'flota',
        title: 'NaviPort | Flota',
        loadComponent: () =>
          import('./web/gerente/flota/gerente-flota.page').then((m) => m.GerenteFlotaPage),
      },
      {
        path: 'cargas',
        title: 'NaviPort | Cargas y contenedores',
        loadComponent: () =>
          import('./web/shared/cargas/web-cargas.page').then((m) => m.WebCargasPage),
      },
      {
        path: 'mantenimientos',
        title: 'NaviPort | Mantenimientos',
        loadComponent: () =>
          import('./web/shared/mantenimientos/web-mantenimientos.page').then(
            (m) => m.WebMantenimientosPage,
          ),
      },
      {
        path: 'incidentes',
        title: 'NaviPort | Incidentes y operaciones',
        loadComponent: () =>
          import('./web/shared/incidentes/web-incidentes.page').then(
            (m) => m.WebIncidentesPage,
          ),
      },
      {
        path: 'alertas',
        title: 'NaviPort | Alertas',
        loadComponent: () =>
          import('./web/gerente/alertas/gerente-alertas.page').then((m) => m.GerenteAlertasPage),
      },
      {
        path: 'reportes',
        title: 'NaviPort | Reportes',
        loadComponent: () =>
          import('./web/gerente/reportes/gerente-reportes.page').then(
            (m) => m.GerenteReportesPage,
          ),
      },
      {
        path: 'soporte',
        title: 'NaviPort | Solicitudes de soporte',
        loadComponent: () =>
          import('./web/shared/soporte/support-inbox.page').then((m) => m.SupportInboxPage),
      },
      {
        path: 'perfil',
        title: 'NaviPort | Mi perfil',
        loadComponent: () => import('./web/shared/perfil/profile.page').then((m) => m.ProfilePage),
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'admin',
    canActivateChild: [requireAdmin],
    loadComponent: () =>
      withNaviIcons(import('./web/admin/admin-shell.component').then((m) => m.AdminShellComponent)),
    children: [
      {
        path: 'auditoria',
        title: 'NaviPort | Auditoría',
        loadComponent: () => import('./web/admin/auditoria/admin-auditoria.page').then(m => m.AdminAuditoriaPage),
      },
      {
        path: 'cotizaciones',
        title: 'NaviPort | Cotizaciones',
        data: { quoteRole: 'admin' },
        loadComponent: () => import('./web/shared/cotizaciones/quotes.page').then(m => m.QuotesPage),
      },
      {
        path: 'constructor-paneles',
        canDeactivate: [(page: ConstructorPanelesPage) => page.flushEditor()],
        title: 'NaviPort | Constructor de paneles',
        loadComponent: () =>
          import('./web/admin/constructor-paneles/constructor-paneles.page').then(
            (m) => m.ConstructorPanelesPage,
          ),
      },
      {
        path: 'reportes',
        title: 'NaviPort | Reportes',
        loadComponent: () =>
          import('./web/admin/reportes/admin-reportes.page').then((m) => m.AdminReportsPage),
      },
      {
        path: 'soporte',
        title: 'NaviPort | Solicitudes de soporte',
        loadComponent: () =>
          import('./web/shared/soporte/support-inbox.page').then((m) => m.SupportInboxPage),
      },
      { path: 'overview', redirectTo: 'reportes', pathMatch: 'full' },
      {
        path: 'buques',
        loadComponent: () =>
          import('./web/admin/buques/admin-buques.page').then((m) => m.AdminBuquesPage),
      },
      {
        path: 'puertos',
        loadComponent: () =>
          import('./web/admin/puertos/admin-puertos.page').then((m) => m.AdminPuertosPage),
      },
      {
        path: 'viajes',
        loadComponent: () =>
          import('./web/admin/viajes/admin-viajes.page').then((m) => m.AdminViajesPage),
      },
      {
        path: 'cargas',
        title: 'NaviPort | Cargas y contenedores',
        loadComponent: () =>
          import('./web/shared/cargas/web-cargas.page').then((m) => m.WebCargasPage),
      },
      {
        path: 'mantenimientos',
        title: 'NaviPort | Mantenimientos',
        loadComponent: () =>
          import('./web/shared/mantenimientos/web-mantenimientos.page').then(
            (m) => m.WebMantenimientosPage,
          ),
      },
      {
        path: 'incidentes',
        title: 'NaviPort | Incidentes y operaciones',
        loadComponent: () =>
          import('./web/shared/incidentes/web-incidentes.page').then(
            (m) => m.WebIncidentesPage,
          ),
      },
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./web/admin/usuarios/admin-usuarios.page').then((m) => m.AdminUsuariosPage),
      },
      {
        path: 'perfil',
        title: 'NaviPort | Mi perfil',
        loadComponent: () => import('./web/shared/perfil/profile.page').then((m) => m.ProfilePage),
      },
      {
        path: '',
        redirectTo: 'buques',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'home',
    redirectTo: redirectToStart,
    pathMatch: 'full',
  },
  {
    path: '',
    redirectTo: redirectToStart,
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: redirectToStart,
  },
];
