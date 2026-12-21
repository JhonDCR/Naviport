import {
  boatOutline, compassOutline, constructOutline, cubeOutline, documentTextOutline, gridOutline, headsetOutline, homeOutline,
  listOutline, locationOutline, mapOutline, peopleOutline, statsChartOutline, warningOutline,
} from 'ionicons/icons';
import type { WebNavItem } from '../shared/ui/web-sidebar.component';

const adminHomePath = '/admin/inicio';
const adminBoardsPath = '/admin/tableros';

/** Menú lateral de Administración. `exact: false` mantiene activo el ítem en sus rutas hijas. */
export const adminNavItems: readonly WebNavItem[] = [
  { label: 'Inicio', icon: homeOutline, path: adminHomePath },
  { group: 'Análisis', label: 'Tableros', icon: gridOutline, path: adminBoardsPath, exact: false },
  { group: 'Análisis', label: 'Reportes', icon: statsChartOutline, path: '/admin/reportes' },
  { group: 'Operación', label: 'Mapa y geocercas', icon: mapOutline, path: '/admin/mapa' },
  { group: 'Operación', label: 'Viajes', icon: compassOutline, path: '/admin/viajes' },
  { group: 'Operación', label: 'Buques', icon: boatOutline, path: '/admin/buques' },
  { group: 'Operación', label: 'Puertos', icon: locationOutline, path: '/admin/puertos' },
  { group: 'Operación', label: 'Cargas', icon: cubeOutline, path: '/admin/cargas' },
  { group: 'Operación', label: 'Mantenimientos', icon: constructOutline, path: '/admin/mantenimientos' },
  { group: 'Operación', label: 'Incidentes', icon: warningOutline, path: '/admin/incidentes' },
  { group: 'Administración', label: 'Usuarios y roles', icon: peopleOutline, path: '/admin/usuarios' },
  { group: 'Administración', label: 'Cotizaciones', icon: documentTextOutline, path: '/admin/cotizaciones' },
  { group: 'Administración', label: 'Soporte', icon: headsetOutline, path: '/admin/soporte' },
  { group: 'Administración', label: 'Auditoría', icon: listOutline, path: '/admin/auditoria' },
];
