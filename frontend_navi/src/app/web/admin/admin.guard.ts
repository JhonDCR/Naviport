import { requireWebRole } from '../acceso/web-role.guard';

export const requireAdmin = requireWebRole('admin');
