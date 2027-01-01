export type SessionChannel = 'web' | 'movil' | 'general';

export interface ActiveSessionEntry {
  token: string;
  canal: SessionChannel;
  createdAt: string;
}

interface SessionRegistryV2 {
  v: 2;
  sessions: Record<string, ActiveSessionEntry>;
}

export const MAX_CONCURRENT_SESSIONS = 10;

function isSessionRegistryV2(value: unknown): value is SessionRegistryV2 {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<SessionRegistryV2>;
  return (
    candidate.v === 2 &&
    typeof candidate.sessions === 'object' &&
    candidate.sessions !== null &&
    !Array.isArray(candidate.sessions)
  );
}

export function parseSessionRegistry(
  rawTokenField?: string | null,
): Record<string, ActiveSessionEntry> {
  if (!rawTokenField) {
    return {};
  }

  if (rawTokenField.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(rawTokenField);
      if (isSessionRegistryV2(parsed)) {
        return { ...parsed.sessions };
      }
    } catch {
      // Fall through to legacy single-token handling
    }
  }

  return {
    legacy: {
      token: rawTokenField,
      canal: 'general',
      createdAt: new Date(0).toISOString(),
    },
  };
}

export function serializeSessionRegistry(
  sessions: Record<string, ActiveSessionEntry>,
): string {
  const payload: SessionRegistryV2 = {
    v: 2,
    sessions,
  };
  return JSON.stringify(payload);
}

export function registerSessionInRegistry(
  existingRawTokenField: string | null | undefined,
  sessionId: string,
  token: string,
  canal: SessionChannel,
  now = new Date(),
): string {
  const sessions = parseSessionRegistry(existingRawTokenField);
  sessions[sessionId] = {
    token,
    canal,
    createdAt: now.toISOString(),
  };

  const entries = Object.entries(sessions);
  if (entries.length > MAX_CONCURRENT_SESSIONS) {
    entries.sort(([, a], [, b]) => a.createdAt.localeCompare(b.createdAt));
    const overflow = entries.length - MAX_CONCURRENT_SESSIONS;
    for (let i = 0; i < overflow; i += 1) {
      delete sessions[entries[i][0]];
    }
  }

  return serializeSessionRegistry(sessions);
}

export function removeSessionFromRegistry(
  existingRawTokenField: string | null | undefined,
  sessionId?: string,
  token?: string,
): { serialized: string | null; remainingCount: number } {
  if (!existingRawTokenField) {
    return { serialized: null, remainingCount: 0 };
  }

  const sessions = parseSessionRegistry(existingRawTokenField);
  if (sessionId && sessions[sessionId]) {
    delete sessions[sessionId];
  } else if (token) {
    for (const [id, entry] of Object.entries(sessions)) {
      if (entry.token === token) {
        delete sessions[id];
      }
    }
  } else {
    return { serialized: null, remainingCount: 0 };
  }

  const remainingCount = Object.keys(sessions).length;
  if (remainingCount === 0) {
    return { serialized: null, remainingCount: 0 };
  }

  return {
    serialized: serializeSessionRegistry(sessions),
    remainingCount,
  };
}

/**
 * Deja en el registro solo la sesión `sessionId` (por ejemplo, tras cambiar la contraseña:
 * el dispositivo que la cambió sigue dentro y el resto queda revocado). `null` si esa sesión no existe.
 */
export function keepOnlySession(
  existingRawTokenField: string | null | undefined,
  sessionId?: string,
): string | null {
  if (!existingRawTokenField || !sessionId) {
    return null;
  }
  const entry = parseSessionRegistry(existingRawTokenField)[sessionId];
  return entry ? serializeSessionRegistry({ [sessionId]: entry }) : null;
}

export function isSessionTokenActive(
  storedTokenField: string | null | undefined,
  candidateToken: string,
  sessionId?: string,
): boolean {
  if (!storedTokenField || !candidateToken) {
    return false;
  }

  if (!storedTokenField.startsWith('{')) {
    return storedTokenField === candidateToken;
  }

  try {
    const parsed: unknown = JSON.parse(storedTokenField);
    if (!isSessionRegistryV2(parsed)) {
      return storedTokenField === candidateToken;
    }

    if (sessionId) {
      return parsed.sessions[sessionId]?.token === candidateToken;
    }

    return Object.values(parsed.sessions).some(
      (entry) => entry.token === candidateToken,
    );
  } catch {
    return storedTokenField === candidateToken;
  }
}

export function resolveSessionChannel(headers?: {
  platform?: string;
  origin?: string;
  userAgent?: string;
}): SessionChannel {
  const platform = headers?.platform?.toLowerCase().trim() ?? '';
  if (
    platform === 'movil' ||
    platform === 'mobile' ||
    platform === 'android' ||
    platform === 'ios' ||
    platform === 'capacitor'
  ) {
    return 'movil';
  }
  if (platform === 'web') {
    return 'web';
  }

  const origin = headers?.origin?.toLowerCase().trim() ?? '';
  if (origin.startsWith('capacitor://') || origin.startsWith('ionic://')) {
    return 'movil';
  }

  const ua = headers?.userAgent?.toLowerCase() ?? '';
  if (
    ua.includes('capacitor') ||
    ua.includes('ionic') ||
    ua.includes('android') ||
    ua.includes('iphone') ||
    ua.includes('ipad')
  ) {
    return 'movil';
  }

  return 'web';
}
