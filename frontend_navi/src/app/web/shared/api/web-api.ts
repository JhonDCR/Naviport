import { environment } from '../../../../environments/environment';

interface WebRequestOptions {
  token?: string;
  signal?: AbortSignal;
  method?: string;
  body?: unknown;
}

const requestTimeoutMs = 10_000;
/** El servidor pide confirmar la contraseña antes de aceptar el cambio. */
const confirmationRequired = 428;
let confirmar: (() => Promise<boolean>) | null = null;

/** Registra quién pregunta la contraseña; si se confirma, la petición rechazada se repite sola. */
export function alPedirConfirmacion(pedir: () => Promise<boolean>): void {
  confirmar = pedir;
}

/** Sin conexión o sin respuesta a tiempo, falla con un mensaje que se puede mostrar; si la canceló quien la pidió, pasa el error tal cual. */
export async function webRequest(path: string, options: WebRequestOptions = {}): Promise<Response> {
  const response = await send(path, options);
  return response.status === confirmationRequired && confirmar && await confirmar() ? send(path, options) : response;
}

async function send(path: string, options: WebRequestOptions): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const timeout = AbortSignal.timeout(requestTimeoutMs);
  try {
    return await fetch(`${environment.webApiBaseUrl}/${path}`, {
      headers,
      method: options.method,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new TypeError('No pudimos conectar con NaviPort. Revisa la conexión y vuelve a intentarlo.', { cause: error });
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readWebData(response: Response): Promise<unknown> {
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !('data' in payload)) throw new Error('Invalid API response');
  return payload['data'];
}
