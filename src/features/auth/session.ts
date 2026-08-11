/**
 * La sessione dell'utente: dove vivono i token e come si rinnovano.
 * Applica `docs/adr/ADR-003-gestione-token.md`, che è vincolante.
 *
 * È un singleton di modulo e **non** un context React di proposito: il gate
 * delle rotte (`beforeLoad`) e il middleware del client girano fuori dal
 * render, dove un hook non è raggiungibile.
 */
import {
  AUTH_PATHS,
  api,
  setAccessTokenProvider,
  setSessionRecovery,
  unwrap
} from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import type { paths } from '@/lib/api/schema';

/**
 * L'unica chiave di storage dell'applicazione, e l'unico file che tocca
 * `localStorage`. Ci vive il refresh token (`ADR-003`).
 */
export const REFRESH_TOKEN_STORAGE_KEY = 'es-block:refresh-token';

/** Lo status che, e solo lui, invalida un token (`ADR-003`). */
const UNAUTHORIZED = 401;

/**
 * `'unknown'` non è «non autenticato»: è «non lo sappiamo ancora», ed è lo
 * stato in cui si resta quando la rete cade. Confonderli butterebbe fuori un
 * utente che ha solo perso il segnale.
 */
export type SessionState = 'unknown' | 'authenticated' | 'unauthenticated';

/** Le credenziali le definisce il contratto, non questo modulo (`ADR-002`). */
export type LoginCredentials =
  paths[typeof AUTH_PATHS.login]['post']['requestBody']['content']['application/json'];

/** Access token: **solo memoria**, mai persistito (`ADR-003`). */
let accessToken: string | null = null;
let sessionState: SessionState = 'unknown';

/**
 * Il rinnovo in corso, se c'è. È tutto il single-flight: chi arriva mentre uno
 * è già in volo riceve *questa* promise invece di aprire un secondo rinnovo.
 */
let refreshInFlight: Promise<string | null> | null = null;

/**
 * Chi ha dati derivati dalla sessione (la cache di TanStack Query) si registra
 * qui e viene avvisato **a ogni** chiusura, volontaria o forzata.
 *
 * È un registro e non una chiamata diretta perché la direzione degli import
 * resta quella di `ADR-003`: questo modulo non conosce TanStack Query, e non
 * deve conoscerlo. Chi possiede il `QueryClient` si annuncia, non viceversa.
 */
const logoutListeners = new Set<() => void>();

/** Registra un listener di logout. Restituisce la disiscrizione. */
export function onLogout(listener: () => void): () => void {
  logoutListeners.add(listener);
  return () => {
    logoutListeners.delete(listener);
  };
}

function notifyLogout(): void {
  for (const listener of logoutListeners) {
    listener();
  }
}

function readRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getSessionState(): SessionState {
  return sessionState;
}

/**
 * Autentica e apre la sessione. Un `401` risale come `ApiError`: il messaggio
 * è già quello del backend, e non distingue email inesistente da password
 * sbagliata (`ADR-002` D4 del backend).
 */
export async function login(credentials: LoginCredentials): Promise<void> {
  const tokens = await unwrap(
    api.POST(AUTH_PATHS.login, { body: credentials })
  );

  accessToken = tokens.accessToken;
  localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, tokens.refreshToken);
  sessionState = 'authenticated';
}

/**
 * Chiude la sessione **in locale**. Fino a M4 del backend non è opponibile al
 * server: il refresh token resta tecnicamente valido fino a scadenza. È un
 * debito registrato in `ADR-003`, non aggirabile lato client.
 *
 * È il **punto unico** di chiusura: ci passa sia l'uscita volontaria sia quella
 * decisa dal middleware, così i listener vengono avvisati in entrambi i casi.
 */
export function logout(): void {
  accessToken = null;
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  sessionState = 'unauthenticated';
  notifyLogout();
}

async function performRefresh(): Promise<string | null> {
  const refreshToken = readRefreshToken();
  if (refreshToken === null) {
    // Niente da rinnovare: anche questa è una chiusura, e passa dal punto
    // unico invece di ripeterne le tre righe (la rimozione dallo storage non
    // ha nulla da rimuovere, ed è la sola differenza).
    logout();
    return null;
  }

  try {
    const renewed = await unwrap(
      api.POST(AUTH_PATHS.refreshToken, { body: { refreshToken } })
    );
    accessToken = renewed.accessToken;
    sessionState = 'authenticated';
    return renewed.accessToken;
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === UNAUTHORIZED) {
      // Il refresh non vale più: la sessione è persa davvero.
      logout();
      return null;
    }
    // Rete caduta, o backend in errore: il token può essere ancora buono.
    // Non si cancella niente e non si butta fuori nessuno (`ADR-003`); lo
    // stato resta `'unknown'` e l'errore lo decide chi ha chiamato.
    throw error;
  }
}

/**
 * Forza un rinnovo, **single-flight**: chiamate concorrenti condividono la
 * stessa promise, e il backend vede un solo `POST /auth/refresh-token`.
 * Restituisce il nuovo access token, o `null` se la sessione è perduta.
 */
export function refreshSession(): Promise<string | null> {
  refreshInFlight ??= performRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/**
 * Garantisce che si sappia a che punto è la sessione, rinnovando solo se
 * serve. È quello che il gate delle rotte attende prima di lasciar passare.
 *
 * Rilancia **solo** sugli errori di rete: un `401` non è un'eccezione, è una
 * risposta, e diventa `'unauthenticated'`.
 */
export async function ensureSession(): Promise<SessionState> {
  if (accessToken !== null) {
    sessionState = 'authenticated';
    return sessionState;
  }

  if (readRefreshToken() === null) {
    sessionState = 'unauthenticated';
    return sessionState;
  }

  await refreshSession();
  return sessionState;
}

/** La sessione come la vedono le rotte, attraverso il contesto del router. */
export interface SessionApi {
  ensureSession: () => Promise<SessionState>;
  getSessionState: () => SessionState;
  getAccessToken: () => string | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => void;
}

export const session: SessionApi = {
  ensureSession,
  getSessionState,
  getAccessToken,
  login,
  logout
};

// Innesto nel client, all'import: da qui in poi ogni richiesta porta l'access
// token e ogni 401 passa dal rinnovo. Non lo fa `main.tsx` perché il client
// deve essere armato anche quando a usarlo è un `beforeLoad`, che gira prima
// di qualsiasi render — e nei test, che montano le rotte senza `main.tsx`.
setAccessTokenProvider(getAccessToken);
setSessionRecovery({
  refreshAccessToken: refreshSession,
  onSessionLost: logout
});
