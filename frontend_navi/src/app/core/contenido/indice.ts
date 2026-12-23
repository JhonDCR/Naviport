import { MANUAL, type ManualDeUso, type PublicoManual } from './ayuda';
import { POLITICAS, type Politica } from './politicas';

/** Cualquier documento que la app puede mostrar para leer: una política o un manual. */
export type DocumentoLegible = Politica | ManualDeUso;

/** Fila del bloque «Ayuda y legal» del Perfil. */
export interface EntradaDocumento {
  readonly id: string;
  readonly titulo: string;
  readonly detalle: string;
  /** Nombre de ionicon registrado en `shared/icons.ts`. */
  readonly icono: string;
  readonly documento: DocumentoLegible;
}

/** Manual del rol y las tres políticas, en el orden en que se muestran en Perfil. */
export function documentosParaPerfil(publico: PublicoManual): readonly EntradaDocumento[] {
  return [
    { id: 'manual', titulo: 'Manual de uso', detalle: 'Cómo usar cada pantalla, paso a paso', icono: 'book-outline', documento: MANUAL[publico] },
    { id: 'privacidad', titulo: 'Privacidad y datos', detalle: 'Qué guardamos y cómo retirar permisos', icono: 'shield-checkmark-outline', documento: POLITICAS.privacidad },
    { id: 'terminos', titulo: 'Términos de uso', detalle: 'Reglas del servicio para cada rol', icono: 'document-text-outline', documento: POLITICAS.terminos },
    { id: 'seguridad', titulo: 'Seguridad y sesiones', detalle: 'Caducidad, cierre de sesión y buenas prácticas', icono: 'lock-closed-outline', documento: POLITICAS.seguridad },
  ];
}
