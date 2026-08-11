import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRouter
} from '@tanstack/react-router';
import { render } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * Montaggio dell'app per i test di flusso: si naviga davvero, e si guarda dove
 * si atterra e cosa è stato chiesto al backend.
 *
 * Solo i moduli dell'app vengono ricaricati a ogni test (lo store dei token è
 * un singleton di modulo); React e il router restano le stesse istanze,
 * altrimenti il `RouterProvider` importato qui e le rotte ricaricate non si
 * parlerebbero.
 */

export const API_BASE = 'http://localhost:3001';

/** Il `fetch` sostituito: le risposte si accodano con `mockResolvedValueOnce`. */
export const fetchMock = vi.fn<(request: Request) => Promise<Response>>();

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

/** Il `204` della cancellazione: nessun corpo, ed è corretto che non ci sia. */
export function noContentResponse(): Response {
  return new Response(null, { status: 204 });
}

/** Quante richieste ha ricevuto un percorso: un login di troppo si vede qui. */
export function callsTo(path: string): Request[] {
  return fetchMock.mock.calls
    .map(([request]) => request)
    .filter((request) => new URL(request.url).pathname.endsWith(path));
}

/** Il corpo JSON di una richiesta, per verificare cosa è stato mandato. */
export async function bodyOf(request: Request): Promise<unknown> {
  return request.clone().json();
}

/**
 * Risposte instradate per `METODO /coda-del-percorso`, invece che accodate.
 *
 * `mockResolvedValueOnce` va benissimo finché le chiamate sono due o tre e in
 * ordine noto. Le pagine di scrittura ne fanno molte di più — sessione, squad,
 * profilo, poi la mutation, poi il refetch che l'invalidazione ha innescato — e
 * una coda posizionale diventa un puzzle in cui l'ordine è la cosa che si
 * rompe per prima, senza che il test stia dicendo niente sull'ordine.
 *
 * Il valore può essere una `Response` o una funzione: la seconda serve quando
 * la risposta deve cambiare **dopo** una scrittura, che è il modo in cui si
 * verifica che un refetch sia davvero partito.
 */
export type RouteHandler = Response | ((request: Request) => Response);

export function routeFetch(routes: Record<string, RouteHandler>): void {
  fetchMock.mockImplementation((request) => {
    const { pathname } = new URL(request.url);

    for (const [key, handler] of Object.entries(routes)) {
      const [method, path] = key.split(' ');
      if (request.method !== method || path === undefined) continue;
      if (!pathname.endsWith(path)) continue;

      return Promise.resolve(
        typeof handler === 'function' ? handler(request) : handler.clone()
      );
    }

    // Nessuna rotta dichiarata: è un errore del test, non uno scenario. Un
    // `undefined` restituito qui diventerebbe un `TypeError` dentro il client,
    // cioè lontanissimo dalla riga che ha dimenticato la rotta.
    throw new Error(
      `Nessuna risposta dichiarata per ${request.method} ${pathname}`
    );
  });
}

export async function mountApp(
  initialPath: string,
  options: { refreshToken?: string } = {}
) {
  vi.resetModules();
  // Il namespace intero, non solo l'oggetto `session`: serve anche la costante
  // della chiave di storage, che è un export a sé.
  const auth = await import('@/features/auth/session');
  const { routeTree } = await import('@/routeTree.gen');

  if (options.refreshToken !== undefined) {
    localStorage.setItem(auth.REFRESH_TOKEN_STORAGE_KEY, options.refreshToken);
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

  const router = createRouter({
    routeTree,
    context: { queryClient, session: auth.session },
    history: createMemoryHistory({ initialEntries: [initialPath] })
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );

  return { router, queryClient, auth };
}
