import type { AccesoDemo } from '../app/core/acceso-demo.model';

/** Cuentas del entorno de prueba (seed del backend). Solo en desarrollo: en producción es `null`. */
export const ACCESO_DEMO: AccesoDemo | null = {
  password: 'naviport123',
  cuentas: [
    { code: 'CLI', role: 'Cliente', email: 'contacto@garyindustries.com', contextos: ['web', 'movil'] },
    { code: 'OPE', role: 'Operador', email: 'operador@naviport.com', contextos: ['movil'] },
    { code: 'ADM', role: 'Administrador', email: 'admin@naviport.com', contextos: ['web'] },
    { code: 'GER', role: 'Gerente', email: 'gerente@naviport.com', contextos: ['web'] },
  ],
};
