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

api.use({
  onRequest({ request }) {
    const token = accessTokenProvider();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    return request;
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
