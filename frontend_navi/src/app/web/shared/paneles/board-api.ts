import { isRecord, readWebData, webRequest } from '../api/web-api';
import { tripStatusLabels, type Trip } from './board-data';
import { isBoard, type Board, type BoardLayout } from './board-layout';

/** Error de la API con el código HTTP, para distinguir sesión expirada (401) de permisos (403). */
export class BoardApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'BoardApiError';
  }
}

export interface Manager {
  id: string;
  name: string;
  email: string;
}

/** Destinatario de una publicación: correo de un gerente activo o `*` para todos. */
export const allManagers = '*';

const fallbackMessage = 'No pudimos completar la acción. Revisa la conexión y vuelve a intentarlo.';

async function request(path: string, token: string, options: { signal?: AbortSignal; body?: unknown } = {}): Promise<unknown> {
  const response = await webRequest(path, {
    token, signal: options.signal, body: options.body, method: options.body === undefined ? 'GET' : 'PUT',
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = isRecord(payload) && typeof payload['message'] === 'string' ? payload['message'] : fallbackMessage;
    throw new BoardApiError(message, response.status);
  }
  return readWebData(response);
}

function invalid(): never {
  throw new BoardApiError('La respuesta del servidor no tiene el formato esperado.', 0);
}

/** El backend rechaza `imageUrl: null`; se omite cuando no hay URL. */
function boardForSave(board: Board): Board {
  return {
    ...board,
    widgets: board.widgets.map(({ imageUrl, ...fields }) => imageUrl == null ? fields : { ...fields, imageUrl }),
  };
}

/** Última versión publicada de un tablero. `recipient` es el ID del gerente o `*` (todos). */
export interface Publication {
  board: Board;
  recipient: string;
}

interface Workspace {
  layout: BoardLayout;
  publications: Publication[];
  /** Textos de versiones anteriores que se quitaron al cargar (el backend no los admite). */
  removedTexts: number;
}

/** Opcionales que MongoDB devuelve como `null` y el contrato trata como ausentes. `target: null` sí significa «sin meta». */
const nullableOptionals = ['imageUrl', 'title', 'color', 'palette', 'mapStyle', 'background', 'kpiVariant', 'groupMetrics', 'x', 'y'] as const;
/** Campos de la visualización de texto, que ya no existe: se descartan al leer. */
const legacyTextFields = ['text', 'textSize', 'uppercase', 'font'] as const;

/** Visualizaciones de texto de versiones anteriores dentro de un tablero almacenado. */
function legacyTexts(value: unknown): number {
  return isRecord(value) && Array.isArray(value['widgets'])
    ? value['widgets'].filter(widget => isRecord(widget) && widget['kind'] === 'text').length : 0;
}

/** Normaliza un tablero almacenado y lo valida; devuelve `null` si no cumple el contrato. Quita los textos heredados. */
function toBoard(value: unknown): Board | null {
  if (!isRecord(value) || !Array.isArray(value['widgets'])) return null;
  const widgets = value['widgets'].filter(widget => !isRecord(widget) || widget['kind'] !== 'text').map((widget: unknown) => {
    if (!isRecord(widget)) return widget;
    const clean = { ...widget };
    for (const key of nullableOptionals) if (clean[key] === null) delete clean[key];
    for (const key of legacyTextFields) delete clean[key];
    if (clean['background'] === 'none') delete clean['background'];
    return clean;
  });
  const board = { ...value, widgets };
  return isBoard(board) ? board : null;
}

function toPublication(value: unknown): Publication | null {
  if (!isRecord(value) || typeof value['recipient'] !== 'string') return null;
  const board = toBoard(value['board']);
  return board && { board, recipient: value['recipient'] };
}

const present = <T>(value: T | null): value is T => value !== null;

export async function loadDrafts(token: string, signal: AbortSignal): Promise<Workspace> {
  const data = await request('paneles/borradores', token, { signal });
  // Se rechaza el conjunto completo: descartar un tablero inválido lo borraría en el siguiente guardado.
  if (!isRecord(data) || !Array.isArray(data['boards']) || typeof data['active'] !== 'string') invalid();
  const boards = data['boards'].map(toBoard);
  if (!boards.every(present)) invalid();
  const publications = Array.isArray(data['publications']) ? data['publications'].map(toPublication).filter(present) : [];
  const removedTexts = data['boards'].reduce((total: number, board: unknown) => total + legacyTexts(board), 0);
  return { layout: { boards, active: data['active'] }, publications, removedTexts };
}

export async function saveDrafts(token: string, layout: BoardLayout, signal?: AbortSignal): Promise<void> {
  await request('paneles/borradores', token, { body: { ...layout, boards: layout.boards.map(boardForSave) }, signal });
}

export async function publishDraft(token: string, id: string, recipient: string, signal?: AbortSignal): Promise<void> {
  await request(`paneles/${encodeURIComponent(id)}/publicacion`, token, { body: { recipient }, signal });
}

export async function loadAssigned(token: string, signal: AbortSignal): Promise<Board[]> {
  const data = await request('paneles/asignados', token, { signal });
  if (!Array.isArray(data)) invalid();
  return data.map(toBoard).filter(present);
}

function isTrip(value: unknown): value is Trip {
  return isRecord(value) && typeof value['codigo'] === 'string'
    && typeof value['estado'] === 'string' && Object.hasOwn(tripStatusLabels, value['estado']);
}

export async function loadTrips(token: string, signal: AbortSignal): Promise<Trip[]> {
  const data = await request('viajes', token, { signal });
  if (!Array.isArray(data)) invalid();
  return data.filter(isTrip);
}

/** Gerentes activos a los que se puede publicar un tablero (`GET /auth/usuarios`, solo Admin). */
export async function loadManagers(token: string, signal: AbortSignal): Promise<Manager[]> {
  const data = await request('auth/usuarios', token, { signal });
  if (!Array.isArray(data)) invalid();
  return data.flatMap(user => isRecord(user) && user['rol'] === 'gerente' && user['activo'] !== false
    && typeof user['_id'] === 'string' && typeof user['correo'] === 'string'
    ? [{ id: user['_id'], email: user['correo'], name: typeof user['nombre'] === 'string' ? user['nombre'] : user['correo'] }]
    : [])
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
