import createClient from 'openapi-fetch';

import { toApiError } from '@/lib/api/errors';
import type { paths } from '@/lib/api/schema';

/**
 * In sviluppo il default è il path relativo `/api`, servito dal proxy di Vite
 * (vite.config.ts): stessa origin, niente CORS. In build si passa
 * `VITE_API_BASE_URL`.
 */
const baseUrl = import.meta.env.VITE_API_BASE_URL ?? '';

export const api = createClient<paths>({ baseUrl });

/** Lo status che, e solo lui, segnala un token non più valido (`ADR-003`). */
const UNAUTHORIZED = 401;

/**
 * Le rotte che *producono* i token. Un `401` qui è la risposta legittima
 * («credenziali sbagliate», «refresh scaduto»), non un access token da
 * rinnovare: farle passare dal giro 401→refresh→retry vorrebbe dire rinnovare
 * per ritentare un login fallito e, sul refresh, chiamare il refresh da sé
 * stesso.
 */
export const AUTH_PATHS = {
  login: '/api/public/v1/auth/login',
  register: '/api/public/v1/auth/register',
  refreshToken: '/api/public/v1/auth/refresh-token'
} as const;

const NON_RETRYABLE_PATHS: ReadonlySet<string> = new Set(
  Object.values(AUTH_PATHS)
);

/**
 * Da dove il client prende l'access token da mettere in `Authorization`.
 *
 * Dove il token viene conservato (memoria, storage, cookie) e come viene
 * rinnovato sono decisioni di FE-M1, non di questo modulo: qui c'è solo il
 * punto di innesto, così la scelta si prende una volta sola e in un ADR.
 */
export type AccessTokenProvider = () => string | null;

let accessTokenProvider: AccessTokenProvider = () => null;

/** Registra la sorgente dell'access token. Chiamata una volta, all'avvio. */
export function setAccessTokenProvider(provider: AccessTokenProvider): void {
  accessTokenProvider = provider;
}

/**
 * Come il client recupera una sessione scaduta.
 *
 * Lo registra `features/auth/session.ts`. La direzione degli import è una sola
 * — la sessione conosce il client, il client non conosce la sessione — così il
 * middleware può rinnovare un token senza che i due moduli si importino a
 * vicenda.
 */
export interface SessionRecovery {
  /**
   * Forza un rinnovo e restituisce il nuovo access token, oppure `null` se la
   * sessione è perduta. Deve essere single-flight: il middleware la chiama una
   * volta per ogni richiesta che incassa un `401`, e sono molte insieme.
   */
  refreshAccessToken: () => Promise<string | null>;
  /** La sessione non è recuperabile: cancellazione locale dei token. */
  onSessionLost: () => void;
}

let sessionRecovery: SessionRecovery | null = null;

/** Registra il recupero di sessione. Chiamata una volta, all'avvio. */
export function setSessionRecovery(recovery: SessionRecovery | null): void {
  sessionRecovery = recovery;
}

/**
 * Copie intatte delle richieste in volo, per `id`. Il corpo di una `Request` si
 * consuma con l'invio: senza una copia presa *prima*, dopo un `401` non ci
 * sarebbe più nulla da rispedire.
 */
const retryableRequests = new Map<string, Request>();

api.use({
  onRequest({ request, schemaPath, id }) {
    const token = accessTokenProvider();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    if (!NON_RETRYABLE_PATHS.has(schemaPath)) {
      retryableRequests.set(id, request.clone());
    }
    return request;
  },

  async onResponse({ response, id, options }) {
    const original = retryableRequests.get(id);
    retryableRequests.delete(id);

    if (response.status !== UNAUTHORIZED || !original || !sessionRecovery) {
      return undefined;
    }

    // Un errore di rete qui **risale al chiamante**: non è un 401, non invalida
    // niente e non deve diventare un logout (`ADR-003`).
    const freshToken = await sessionRecovery.refreshAccessToken();
    if (freshToken === null) {
      // Il refresh ha risposto 401: la sessione è già stata chiusa dallo store.
      // Il 401 originale prosegue e diventa un `ApiError` in `unwrap`.
      return undefined;
    }

    const retry = original.clone();
    retry.headers.set('Authorization', `Bearer ${freshToken}`);
    // Si rispedisce con `options.fetch`, non con `api.*`: il retry **non**
    // rientra nei middleware, quindi un 401 che si ripete non può innescare un
    // secondo giro. Una richiesta, un solo retry, nessun ciclo possibile.
    const retried = await options.fetch(retry);

    if (retried.status === UNAUTHORIZED) {
      sessionRecovery.onSessionLost();
    }
    return retried;
  },

  onError({ id }) {
    // Errore di rete: nessun retry e nessun logout in FE-M1a, ma la copia va
    // liberata comunque, altrimenti la mappa cresce a ogni richiesta fallita.
    retryableRequests.delete(id);
    return undefined;
  }
});

/** La forma che openapi-fetch restituisce per ogni chiamata. */
interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Trasforma il risultato `{ data, error }` di openapi-fetch in un valore o in
 * un `ApiError` lanciato: è la forma che TanStack Query si aspetta, e impedisce
 * che un errore venga ignorato per distrazione leggendo solo `data`.
 */
export async function unwrap<T>(promise: Promise<FetchResult<T>>): Promise<T> {
  const { data, error, response } = await promise;

  if (!response.ok) {
    throw toApiError(response, error);
  }

  // 204: nessun corpo, ed è la risposta corretta per una cancellazione.
  return data as T;
}
