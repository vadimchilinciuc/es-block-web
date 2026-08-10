import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * I criteri di Verifica di `docs/adr/ADR-003-gestione-token.md`, eseguibili.
 *
 * Qui girano il client vero e lo store vero: l'unica finzione è `fetch`. Un
 * test che imitasse il comportamento del middleware non direbbe nulla sul
 * middleware.
 */

const API_BASE = 'http://localhost:3001';
const LOGIN_PATH = '/api/public/v1/auth/login';
const REFRESH_PATH = '/api/public/v1/auth/refresh-token';
const PROFILE_PATH = '/api/public/v1/profile';

/**
 * Token deliberatamente **non** JWT: non hanno punti, non sono base64, non si
 * decodificano. Se un punto qualsiasi del client provasse a leggerne `exp` o
 * un claim, questi test si spaccherebbero. È il criterio «token opachi»
 * verificato dai dati, non da un'asserzione.
 *
 * Nessuno dei tre è sottostringa di un altro: le asserzioni «questo token non
 * compare qui» cercano per sottostringa, e token simili le farebbero passare
 * (o fallire) per omonimia invece che nel merito.
 */
const OPAQUE_ACCESS = 'access-token-non-e-un-jwt';
const OPAQUE_ACCESS_RENEWED = 'access-token-rinnovato-nemmeno';
const OPAQUE_REFRESH = 'refresh-token-tantomeno';

const CREDENTIALS = { email: 'player@es-block.gg', password: 'password123' };

const fetchMock = vi.fn<(request: Request) => Promise<Response>>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

function tokens(): Response {
  return json(200, {
    accessToken: OPAQUE_ACCESS,
    refreshToken: OPAQUE_REFRESH
  });
}

function unauthorized(): Response {
  return json(401, {
    statusCode: 401,
    error: 'Unauthorized',
    message: 'Non autorizzato.'
  });
}

/**
 * Una coda di risposte per percorso: consumandole in ordine, il test dichiara
 * anche *quante* richieste si aspetta. Una richiesta in più esplode invece di
 * riciclare in silenzio l'ultima risposta.
 */
function respondInOrder(routes: Record<string, Response[]>): void {
  fetchMock.mockImplementation((request) => {
    const path = new URL(request.url).pathname;
    const next = routes[path]?.shift();
    if (!next) {
      throw new Error(
        `Nessuna risposta preparata per ${request.method} ${path}`
      );
    }
    return Promise.resolve(next);
  });
}

/** Le richieste arrivate a un percorso, in ordine di invio. */
function callsTo(path: string): Request[] {
  return fetchMock.mock.calls
    .map(([request]) => request)
    .filter((request) => new URL(request.url).pathname === path);
}

function storageKeys(storage: Storage): string[] {
  return Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '');
}

function storageContents(storage: Storage): string {
  return storageKeys(storage)
    .map((key) => `${key}=${storage.getItem(key) ?? ''}`)
    .join('\n');
}

/**
 * Ricarica i moduli a ogni test. Lo store è un singleton di modulo: senza
 * reset, lo stato lasciato da un test diventerebbe la premessa del successivo.
 * E il client va ricreato **dopo** lo stub di `fetch`, che `createClient`
 * cattura una volta sola, alla creazione.
 */
async function loadAuth() {
  vi.resetModules();
  const session = await import('@/features/auth/session');
  return { session };
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('dove finiscono i token', () => {
  test('il login persiste solo il refresh token: l’access non tocca nessuno storage', async () => {
    // Arrange
    respondInOrder({ [LOGIN_PATH]: [tokens()] });
    const { session } = await loadAuth();

    // Act
    await session.login(CREDENTIALS);

    // Assert — una sola chiave, ed è quella dichiarata dal modulo
    expect(storageKeys(localStorage)).toEqual([
      session.REFRESH_TOKEN_STORAGE_KEY
    ]);
    expect(localStorage.getItem(session.REFRESH_TOKEN_STORAGE_KEY)).toBe(
      OPAQUE_REFRESH
    );
    // L'access token vive solo in memoria: non deve comparire da nessuna parte
    expect(storageContents(localStorage)).not.toContain(OPAQUE_ACCESS);
    expect(storageContents(sessionStorage)).not.toContain(OPAQUE_ACCESS);
    expect(sessionStorage.length).toBe(0);
    expect(session.getAccessToken()).toBe(OPAQUE_ACCESS);
  });
});

describe('token opachi', () => {
  test('un giro completo funziona con token che non sono JWT', async () => {
    // Arrange — login, poi una richiesta protetta, poi un rinnovo
    respondInOrder({
      [LOGIN_PATH]: [tokens()],
      [PROFILE_PATH]: [json(200, { id: 'u1', username: 'player' })],
      [REFRESH_PATH]: [json(200, { accessToken: OPAQUE_ACCESS_RENEWED })]
    });
    const { session } = await loadAuth();
    const { api, unwrap } = await import('@/lib/api/client');

    // Act
    await session.login(CREDENTIALS);
    await unwrap(api.GET('/api/public/v1/profile'));
    const renewed = await session.refreshSession();

    // Assert — i token viaggiano interi, così come il backend li ha mandati
    expect(callsTo(PROFILE_PATH)[0]?.headers.get('Authorization')).toBe(
      `Bearer ${OPAQUE_ACCESS}`
    );
    expect(renewed).toBe(OPAQUE_ACCESS_RENEWED);
    expect(session.getAccessToken()).toBe(OPAQUE_ACCESS_RENEWED);
  });
});

describe('single-flight del rinnovo', () => {
  test('tre ensureSession concorrenti producono un solo POST /auth/refresh-token', async () => {
    // Arrange — una sola risposta di refresh in coda: la seconda richiesta
    // esploderebbe, ed è esattamente il difetto che questo test cerca
    respondInOrder({
      [REFRESH_PATH]: [json(200, { accessToken: OPAQUE_ACCESS_RENEWED })]
    });
    const { session } = await loadAuth();
    localStorage.setItem(session.REFRESH_TOKEN_STORAGE_KEY, OPAQUE_REFRESH);

    // Act — nessun await fra le tre: si scontrano davvero
    const states = await Promise.all([
      session.ensureSession(),
      session.ensureSession(),
      session.ensureSession()
    ]);

    // Assert
    expect(callsTo(REFRESH_PATH)).toHaveLength(1);
    expect(states).toEqual(['authenticated', 'authenticated', 'authenticated']);
  });
});

describe('il giro 401 → refresh → retry', () => {
  test('una richiesta protetta che incassa 401 si ripete una volta col token nuovo', async () => {
    // Arrange
    respondInOrder({
      [LOGIN_PATH]: [tokens()],
      [PROFILE_PATH]: [
        unauthorized(),
        json(200, { id: 'u1', username: 'player' })
      ],
      [REFRESH_PATH]: [json(200, { accessToken: OPAQUE_ACCESS_RENEWED })]
    });
    const { session } = await loadAuth();
    const { api, unwrap } = await import('@/lib/api/client');
    await session.login(CREDENTIALS);

    // Act
    const profile = await unwrap(api.GET('/api/public/v1/profile'));

    // Assert — due tentativi, il secondo col token rinnovato
    const attempts = callsTo(PROFILE_PATH);
    expect(attempts).toHaveLength(2);
    expect(attempts[0]?.headers.get('Authorization')).toBe(
      `Bearer ${OPAQUE_ACCESS}`
    );
    expect(attempts[1]?.headers.get('Authorization')).toBe(
      `Bearer ${OPAQUE_ACCESS_RENEWED}`
    );
    expect(profile.username).toBe('player');
  });

  test('un 401 che si ripete dopo il rinnovo chiude la sessione e non innesca un ciclo', async () => {
    // Arrange — la rotta protetta risponde 401 due volte di fila
    respondInOrder({
      [LOGIN_PATH]: [tokens()],
      [PROFILE_PATH]: [unauthorized(), unauthorized()],
      [REFRESH_PATH]: [json(200, { accessToken: OPAQUE_ACCESS_RENEWED })]
    });
    const { session } = await loadAuth();
    const { api, unwrap } = await import('@/lib/api/client');
    const { ApiError } = await import('@/lib/api/errors');
    await session.login(CREDENTIALS);

    // Act
    const failure = unwrap(api.GET('/api/public/v1/profile'));

    // Assert — l'errore esce, e i tentativi restano due: uno e un solo retry
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    expect(callsTo(PROFILE_PATH)).toHaveLength(2);
    expect(callsTo(REFRESH_PATH)).toHaveLength(1);
    expect(session.getSessionState()).toBe('unauthenticated');
    expect(session.getAccessToken()).toBeNull();
    expect(localStorage.getItem(session.REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
  });
});

describe('401 e caduta di rete non sono la stessa cosa', () => {
  test('un refresh che risponde 401 chiude la sessione e cancella il refresh token', async () => {
    // Arrange
    respondInOrder({ [REFRESH_PATH]: [unauthorized()] });
    const { session } = await loadAuth();
    localStorage.setItem(session.REFRESH_TOKEN_STORAGE_KEY, OPAQUE_REFRESH);

    // Act
    const state = await session.ensureSession();

    // Assert
    expect(state).toBe('unauthenticated');
    expect(localStorage.getItem(session.REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(session.getAccessToken()).toBeNull();
  });

  test('un refresh che fallisce per rete non cancella niente e non butta fuori nessuno', async () => {
    // Arrange — `fetch` rigetta: è così che si presenta una rete caduta
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const { session } = await loadAuth();
    localStorage.setItem(session.REFRESH_TOKEN_STORAGE_KEY, OPAQUE_REFRESH);

    // Act
    const attempt = session.ensureSession();

    // Assert — l'errore risale a chi ha chiamato, il token resta al suo posto
    await expect(attempt).rejects.toBeInstanceOf(TypeError);
    expect(localStorage.getItem(session.REFRESH_TOKEN_STORAGE_KEY)).toBe(
      OPAQUE_REFRESH
    );
    // Non «non autenticato»: non lo sappiamo, ed è un'informazione diversa
    expect(session.getSessionState()).toBe('unknown');
  });
});
