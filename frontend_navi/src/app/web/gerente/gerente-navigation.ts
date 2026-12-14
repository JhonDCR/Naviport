import {
  boatOutline, cubeOutline, gridOutline, headsetOutline, homeOutline, mapOutline, notificationsOutline, statsChartOutline, warningOutline,
} from 'ionicons/icons';
import type { WebNavItem } from '../shared/ui/web-sidebar.component';

export const gerenteHome = '/gerente/inicio';
export const gerenteAlerts = '/gerente/alertas';
export const gerenteProfile = '/gerente/perfil';

/** Menú lateral de Gerencia; el marco añade a «Alertas» la cantidad de pendientes. */
export const gerenteNavItems: readonly WebNavItem[] = [
  { label: 'Inicio', icon: homeOutline, path: gerenteHome },
  { label: 'Alertas', icon: notificationsOutline, path: gerenteAlerts, pinned: true },
  { group: 'Operación', label: 'Mapa en vivo', icon: mapOutline, path: '/gerente/mapa' },
  { group: 'Operación', label: 'Cargas', icon: cubeOutline, path: '/gerente/cargas' },
  { group: 'Operación', label: 'Flota', icon: boatOutline, path: '/gerente/flota', exact: false },
  { group: 'Operación', label: 'Incidentes', icon: warningOutline, path: '/gerente/incidentes' },
  { group: 'Análisis', label: 'Tableros', icon: gridOutline, path: '/gerente/tableros' },
  { group: 'Análisis', label: 'Reportes', icon: statsChartOutline, path: '/gerente/reportes' },
  { group: 'Ayuda', label: 'Soporte', icon: headsetOutline, path: '/gerente/soporte' },
];
