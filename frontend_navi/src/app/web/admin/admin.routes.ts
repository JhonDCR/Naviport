import type { CanDeactivateFn, Routes } from '@angular/router';
import type { TableroEditorPage } from './tableros/editor/tablero-editor.page';

/** Al salir del editor se guarda lo pendiente; solo se pregunta si el servidor rechazó el guardado. */
const saveBoardBeforeLeaving: CanDeactivateFn<TableroEditorPage> = page => page.canLeave();

/** `ownHeading`: la página dibuja su propio h1 y el shell no añade el título del menú. */
export const adminRoutes: Routes = [
  {
    path: 'inicio',
    title: 'NaviPort | Inicio',
    data: { ownHeading: true },
    loadComponent: () => import('./inicio/admin-inicio.page').then(m => m.AdminInicioPage),
  },
  {
    path: 'tableros',
    title: 'NaviPort | Tableros',
    data: { ownHeading: true },
    loadComponent: () => import('./tableros/lista/tableros-lista.page').then(m => m.TablerosListaPage),
  },
  {
    path: 'tableros/:id',
    title: 'NaviPort | Tablero',
    data: { ownHeading: true, editing: true },
    loadComponent: () => import('./tableros/vista/tablero-vista.page').then(m => m.TableroVistaPage),
  },
  {
    path: 'tableros/:id/editar',
    title: 'NaviPort | Editar tablero',
    data: { ownHeading: true, editing: true },
    canDeactivate: [saveBoardBeforeLeaving],
    loadComponent: () => import('./tableros/editor/tablero-editor.page').then(m => m.TableroEditorPage),
  },
  { path: 'constructor-paneles', redirectTo: 'tableros', pathMatch: 'full' },
  {
    path: 'reportes',
    title: 'NaviPort | Reportes',
    data: { ownHeading: true },
    loadComponent: () => import('./reportes/admin-reportes.page').then(m => m.AdminReportsPage),
  },
  {
    path: 'soporte',
    title: 'NaviPort | Solicitudes de soporte',
    data: { ownHeading: true },
    loadComponent: () => import('../shared/soporte/support-inbox.page').then(m => m.SupportInboxPage),
  },
  { path: 'overview', redirectTo: 'inicio', pathMatch: 'full' },
  {
    path: 'viajes',
    title: 'NaviPort | Viajes',
    loadComponent: () => import('./viajes/admin-viajes.page').then(m => m.AdminViajesPage),
  },
  {
    path: 'cargas',
    title: 'NaviPort | Cargas y contenedores',
    data: { ownHeading: true },
    loadComponent: () => import('../shared/cargas/web-cargas.page').then(m => m.WebCargasPage),
  },
  {
    path: 'mantenimientos',
    title: 'NaviPort | Mantenimientos',
    data: { ownHeading: true },
    loadComponent: () => import('../shared/mantenimientos/web-mantenimientos.page').then(m => m.WebMantenimientosPage),
  },
  {
    path: 'incidentes',
    title: 'NaviPort | Incidentes y operaciones',
    data: { ownHeading: true },
    loadComponent: () => import('../shared/incidentes/web-incidentes.page').then(m => m.WebIncidentesPage),
  },
  {
    path: 'mapa',
    title: 'NaviPort | Mapa en vivo',
    data: { mode: 'admin', ownHeading: true },
    loadComponent: () => import('../shared/geo/geo-mapa.page').then(m => m.GeoMapaPage),
  },
  {
    path: 'buques',
    title: 'NaviPort | Buques',
    loadComponent: () => import('./buques/admin-buques.page').then(m => m.AdminBuquesPage),
  },
  {
    path: 'puertos',
    title: 'NaviPort | Puertos',
    loadComponent: () => import('./puertos/admin-puertos.page').then(m => m.AdminPuertosPage),
  },
  {
    path: 'usuarios',
    title: 'NaviPort | Usuarios y roles',
    loadComponent: () => import('./usuarios/admin-usuarios.page').then(m => m.AdminUsuariosPage),
  },
  {
    path: 'cotizaciones',
    title: 'NaviPort | Cotizaciones',
    data: { quoteRole: 'admin' },
    loadComponent: () => import('../shared/cotizaciones/quotes.page').then(m => m.QuotesPage),
  },
  {
    path: 'auditoria',
    title: 'NaviPort | Auditoría',
    loadComponent: () => import('./auditoria/admin-auditoria.page').then(m => m.AdminAuditoriaPage),
  },
  {
    path: 'perfil',
    title: 'NaviPort | Mi perfil',
    data: { ownHeading: true },
    loadComponent: () => import('../shared/perfil/profile.page').then(m => m.ProfilePage),
  },
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
];
