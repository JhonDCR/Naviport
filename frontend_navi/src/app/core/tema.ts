/**
 * Tema claro/oscuro de la app (móvil y web comparten la clase `navi-dark` y esta clave).
 *
 * Regla única, para que nunca aparezca una pantalla oscura sin haberlo pedido:
 * 1. Manda la elección guardada en este dispositivo (`naviport_dark_mode`).
 * 2. Si el dispositivo nunca eligió, la preferencia de la cuenta (`preferencias.modoOscuro`) lo siembra una sola
 *    vez, al iniciar sesión y antes de la primera pantalla; después ya es la elección del dispositivo.
 * 3. Sin ninguna de las dos, claro. El tema del sistema operativo no se usa.
 *
 * El interruptor de Perfil guarda en el dispositivo y en la cuenta; cargar el perfil ya no cambia el tema.
 */
export const CLAVE_TEMA = 'naviport_dark_mode';

/** La elección de este dispositivo, o `null` si nunca eligió. */
export function temaGuardado(): boolean | null {
  try {
    const valor = localStorage.getItem(CLAVE_TEMA);
    return valor === 'true' ? true : valor === 'false' ? false : null;
  } catch {
    return null;
  }
}

/** Tema efectivo al arrancar: la elección del dispositivo o claro. */
export function temaInicial(): boolean {
  return temaGuardado() ?? false;
}

export function guardarTema(oscuro: boolean): void {
  try {
    localStorage.setItem(CLAVE_TEMA, String(oscuro));
  } catch {
    /* Sin almacenamiento el tema dura lo que la pestaña. */
  }
}

export function aplicarTema(oscuro: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('navi-dark', oscuro);
  document.body?.classList.toggle('navi-dark', oscuro);
}

interface PerfilConTema {
  preferencias?: { modoOscuro?: unknown };
}

/**
 * Paso 2 de la regla: si el dispositivo no eligió, adopta la preferencia de la cuenta. Espera como mucho
 * `esperaMs` para no frenar el inicio de sesión; si el perfil no llega a tiempo o falla, se queda en claro.
 * Devuelve el tema aplicado, o `null` si no cambió nada.
 */
export async function sembrarTemaDeCuenta(
  leerPerfil: () => Promise<PerfilConTema>,
  esperaMs = 1500,
): Promise<boolean | null> {
  if (temaGuardado() !== null) return null;
  let espera: ReturnType<typeof setTimeout> | undefined;
  try {
    const perfil = await Promise.race([
      leerPerfil(),
      new Promise<null>((resolve) => (espera = setTimeout(() => resolve(null), esperaMs))),
    ]);
    const oscuro = perfil?.preferencias?.modoOscuro;
    if (typeof oscuro !== 'boolean') return null;
    guardarTema(oscuro);
    aplicarTema(oscuro);
    return oscuro;
  } catch {
    return null;
  } finally {
    clearTimeout(espera);
  }
}
