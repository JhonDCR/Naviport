import type { Routes } from '@angular/router';

export const gerenteRoutes: Routes = [
  {
    path: 'inicio',
    title: 'NaviPort | Inicio de gerencia',
    loadComponent: () => import('./inicio/gerente-inicio.page').then(m => m.GerenteInicioPage),
  },
  {
    path: 'alertas',
    title: 'NaviPort | Alertas',
    loadComponent: () => import('./alertas/gerente-alertas.page').then(m => m.GerenteAlertasPage),
  },
  {
    path: 'cargas',
    title: 'NaviPort | Cargas y contenedores',
    loadComponent: () => import('../shared/cargas/web-cargas.page').then(m => m.WebCargasPage),
  },
  {
    path: 'flota',
    title: 'NaviPort | Flota',
    loadComponent: () => import('./flota/gerente-flota.page').then(m => m.GerenteFlotaPage),
    children: [
      { path: '', loadComponent: () => import('./flota/gerente-buques.component').then(m => m.GerenteBuquesComponent) },
      {
        path: 'mantenimientos',
        title: 'NaviPort | Mantenimientos',
        data: { embedded: true },
        loadComponent: () => import('../shared/mantenimientos/web-mantenimientos.page').then(m => m.WebMantenimientosPage),
      },
    ],
  },
  {
    path: 'mapa',
    title: 'NaviPort | Mapa en vivo',
    data: { mode: 'gerente' },
    loadComponent: () => import('../shared/geo/geo-mapa.page').then(m => m.GeoMapaPage),
  },
  {
    path: 'incidentes',
    title: 'NaviPort | Incidentes y operaciones',
    loadComponent: () => import('../shared/incidentes/web-incidentes.page').then(m => m.WebIncidentesPage),
  },
  {
    path: 'tableros',
    title: 'NaviPort | Tableros de gerencia',
    loadComponent: () => import('./tableros/gerente-tableros.page').then(m => m.GerenteTablerosPage),
  },
  {
    path: 'reportes',
    title: 'NaviPort | Reportes',
    loadComponent: () => import('./reportes/gerente-reportes.page').then(m => m.GerenteReportesPage),
  },
  {
    path: 'soporte',
    title: 'NaviPort | Solicitudes de soporte',
    loadComponent: () => import('../shared/soporte/support-inbox.page').then(m => m.SupportInboxPage),
  },
  {
    path: 'perfil',
    title: 'NaviPort | Mi perfil',
    loadComponent: () => import('../shared/perfil/profile.page').then(m => m.ProfilePage),
  },
  // Direcciones anteriores: enlaces guardados y accesos que aún las usan.
  { path: 'dashboard', redirectTo: 'inicio', pathMatch: 'full' },
  { path: 'resumen-operativo', redirectTo: 'inicio', pathMatch: 'full' },
  { path: 'mantenimientos', redirectTo: 'flota/mantenimientos', pathMatch: 'full' },
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
];
