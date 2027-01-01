const CLAVE = 'naviport.envio-fijado';

/** Envío que el cliente quiere ver primero en Inicio; se recuerda en este teléfono. */
export function envioFijado(): string | null {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}

export function fijarEnvio(id: string | null): void {
  try {
    if (id) localStorage.setItem(CLAVE, id);
    else localStorage.removeItem(CLAVE);
  } catch { /* sin almacenamiento, el envío destacado lo elige la app */ }
}
