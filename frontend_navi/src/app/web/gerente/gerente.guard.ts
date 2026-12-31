import { requireWebRole } from '../acceso/web-role.guard';

export const requireManager = requireWebRole('gerente');
