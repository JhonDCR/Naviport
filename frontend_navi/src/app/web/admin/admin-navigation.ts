import {
  boatOutline, compassOutline, constructOutline, cubeOutline, documentTextOutline, gridOutline, headsetOutline, homeOutline,
  listOutline, locationOutline, peopleOutline, personCircleOutline, statsChartOutline, warningOutline,
} from 'ionicons/icons';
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
  { label: 'Cargas', icon: cubeOutline, path: '/admin/cargas' },
  { label: 'Mantenimientos', icon: constructOutline, path: '/admin/mantenimientos' },
  { label: 'Incidentes', icon: warningOutline, path: '/admin/incidentes' },
  { label: 'Usuarios y roles', icon: peopleOutline, path: '/admin/usuarios' },
  { label: 'Cotizaciones', icon: documentTextOutline, path: '/admin/cotizaciones' },
  { label: 'Soporte', icon: headsetOutline, path: '/admin/soporte' },
  { label: 'Auditoría', icon: listOutline, path: '/admin/auditoria' },
  { label: 'Mi perfil', icon: personCircleOutline, path: '/admin/perfil' },
];
