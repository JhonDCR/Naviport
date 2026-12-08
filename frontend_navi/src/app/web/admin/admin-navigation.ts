import { boatOutline, compassOutline, documentTextOutline, gridOutline, homeOutline, listOutline, locationOutline, peopleOutline, personCircleOutline, statsChartOutline } from 'ionicons/icons';
import type { WebNavItem } from '../shared/ui/web-sidebar.component';

export const adminHomePath = '/admin/inicio';
export const adminBoardsPath = '/admin/tableros';

/** Menú lateral de Administración. `exact: false` mantiene activo el ítem en sus rutas hijas. */
export const adminNavItems: readonly WebNavItem[] = [
  { label: 'Inicio', icon: homeOutline, path: adminHomePath },
  { label: 'Tableros', icon: gridOutline, path: adminBoardsPath, exact: false },
  { label: 'Reportes', icon: statsChartOutline, path: '/admin/reportes' },
  { label: 'Viajes', icon: compassOutline, path: '/admin/viajes' },
  { label: 'Buques', icon: boatOutline, path: '/admin/buques' },
  { label: 'Puertos', icon: locationOutline, path: '/admin/puertos' },
  { label: 'Usuarios y roles', icon: peopleOutline, path: '/admin/usuarios' },
  { label: 'Cotizaciones', icon: documentTextOutline, path: '/admin/cotizaciones' },
  { label: 'Auditoría', icon: listOutline, path: '/admin/auditoria' },
  { label: 'Mi perfil', icon: personCircleOutline, path: '/admin/perfil' },
];
