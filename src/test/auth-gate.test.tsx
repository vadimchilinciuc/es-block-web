import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRouter
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * Il gate di `src/routes/_auth.tsx` visto da fuori: si naviga davvero verso una
 * rotta protetta e si guarda dove si atterra.
 *
 * Solo i moduli dell'app vengono ricaricati a ogni test (lo store è un
 * singleton); React e il router restano le stesse istanze, altrimenti il
 * `RouterProvider` importato qui e le rotte ricaricate non si parlerebbero.
 */

const API_BASE = 'http://localhost:3001';
const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

const fetchMock = vi.fn<(request: Request) => Promise<Response>>();

async function buildRouter(initialPath: string) {
  vi.resetModules();
  // Il namespace intero, non solo l'oggetto `session`: serve anche la costante
  // della chiave di storage, che è un export a sé.
  const auth = await import('@/features/auth/session');
  const { routeTree } = await import('@/routeTree.gen');

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });

  const router = createRouter({
    routeTree,
    context: { queryClient, session: auth.session },
    history: createMemoryHistory({ initialEntries: [initialPath] })
  });

  return { router, queryClient, auth };
}

function renderRouter(
  router: Parameters<typeof RouterProvider>[0]['router'],
  queryClient: QueryClient
) {
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('gate delle rotte protette', () => {
  test('senza sessione, /profile porta al login e ricorda dove si stava andando', async () => {
    // Arrange — nessun refresh token: non c'è niente da rinnovare
    const { router, queryClient } = await buildRouter('/profile');

    // Act
    renderRouter(router, queryClient);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Accedi' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toEqual({ redirect: '/profile' });
    // Nessuna richiesta: senza refresh token non si disturba il backend
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('con un refresh token valido, /profile si apre dopo il rinnovo silenzioso', async () => {
    // Arrange
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ accessToken: OPAQUE_ACCESS }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );
    const { router, queryClient, auth } = await buildRouter('/profile');
    localStorage.setItem(auth.REFRESH_TOKEN_STORAGE_KEY, OPAQUE_REFRESH);

    // Act
    renderRouter(router, queryClient);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Profilo' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
  });

  test('con la rete caduta non si finisce al login: si può riprovare, e il token resta', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const { router, queryClient, auth } = await buildRouter('/profile');
    localStorage.setItem(auth.REFRESH_TOKEN_STORAGE_KEY, OPAQUE_REFRESH);

    // Act
    renderRouter(router, queryClient);

    // Assert — l'errore di rete è una cosa, il 401 un'altra (`ADR-003`)
    expect(
      await screen.findByRole('heading', { name: 'Sessione non verificabile' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Riprova' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
    expect(localStorage.getItem(auth.REFRESH_TOKEN_STORAGE_KEY)).toBe(
      OPAQUE_REFRESH
    );
  });
});
