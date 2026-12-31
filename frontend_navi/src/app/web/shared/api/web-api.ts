import { environment } from '../../../../environments/environment';

interface WebRequestOptions {
  token?: string;
  signal?: AbortSignal;
  method?: string;
  body?: unknown;
}

const requestTimeoutMs = 10_000;

export function webRequest(path: string, options: WebRequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const timeout = AbortSignal.timeout(requestTimeoutMs);
  return fetch(`${environment.webApiBaseUrl}/${path}`, {
    headers,
    method: options.method,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readWebData(response: Response): Promise<unknown> {
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !('data' in payload)) throw new Error('Invalid API response');
  return payload['data'];
}
