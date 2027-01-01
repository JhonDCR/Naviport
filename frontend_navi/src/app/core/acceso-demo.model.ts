/**
 * Acceso de prueba por rol (botones «Entrar como …» del login web y móvil).
 *
 * Invariante de seguridad: los datos viven en `src/environments/acceso-demo.ts`, que el build de producción
 * sustituye por `acceso-demo.prod.ts` (`fileReplacements` en `angular.json`). Así la contraseña y los correos
 * de prueba no llegan al bundle publicable y el acceso rápido desaparece de la interfaz. La excepción es explícita:
 * la configuración `demo` (`npm run android:demo`) quita esa sustitución para presentar la app sin escribir correos.
 */
export type ContextoAcceso = 'web' | 'movil';

export interface QuickAccount {
  /** Sigla visible (CLI, OPE, ADM, GER). */
  code: string;
  /** Nombre completo del rol, para el lector de pantalla y el texto de ayuda. */
  role: string;
  email: string;
  /** Interfaces en las que el rol trabaja. */
  contextos: readonly ContextoAcceso[];
}

export interface AccesoDemo {
  password: string;
  cuentas: readonly QuickAccount[];
}
