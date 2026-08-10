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
