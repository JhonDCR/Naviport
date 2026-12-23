import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { movilRoutes } from './movil/movil.routes';
import { requireManager } from './web/gerente/gerente.guard';
import { gerenteRoutes } from './web/gerente/gerente.routes';
import { requireAdmin } from './web/admin/admin.guard';
import { adminRoutes } from './web/admin/admin.routes';
import { inicioSegunVista, seguirVistaMovil } from './core/cambio-de-vista';

export const isNative = Capacitor.isNativePlatform();
const redirectToStart = () => inicioSegunVista();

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

// En el navegador la app móvil vive junto a la web: la vista móvil la usa en lugar del sitio.
const browserMobileRoutes: Routes = !isNative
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
    canActivate: [seguirVistaMovil],
    loadComponent: () => import('./web/servicios/servicios.page').then((m) => m.ServiciosPage),
  },
  ...accessRoutes,
  ...browserMobileRoutes,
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
      canActivate: [seguirVistaMovil],
      loadComponent: () => import('./web/referencia/guia.page').then((m) => m.GuiaPage),
    })),
    {
      path: 'contenedores',
      title: 'NaviPort | Contenedores y dimensiones',
      canActivate: [seguirVistaMovil],
      loadComponent: () => import('./web/referencia/contenedores.page').then((m) => m.ContenedoresPage),
    },
    ...[
      ['privacidad', 'Privacidad y datos'],
      ['terminos', 'Términos de uso'],
      ['seguridad', 'Seguridad y sesiones'],
    ].map(([path, title]) => ({
      path,
      title: `NaviPort | ${title}`,
      data: { politica: path },
      canActivate: [seguirVistaMovil],
      loadComponent: () => import('./web/referencia/politica.page').then((m) => m.PoliticaPage),
    })),
    {
      path: 'portal-cliente',
      canActivate: [seguirVistaMovil],
      loadChildren: () => import('./web/cliente/cliente.routes').then((m) => m.clienteRoutes),
    },
  ] : []),
  {
    path: 'gerente',
    // En vista móvil, Gerencia ve el aviso del acceso móvil (o abre el panel con ?vista=web).
    canActivate: [seguirVistaMovil],
    canActivateChild: [requireManager],
    loadComponent: () =>
      withNaviIcons(import('./web/gerente/gerente-shell.component').then((m) => m.GerenteShellComponent)),
    children: gerenteRoutes,
  },
  {
    path: 'admin',
    canActivate: [seguirVistaMovil],
    canActivateChild: [requireAdmin],
    loadComponent: () =>
      withNaviIcons(import('./web/admin/admin-shell.component').then((m) => m.AdminShellComponent)),
    children: adminRoutes,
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
