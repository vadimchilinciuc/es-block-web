import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRoute,
  createRouter
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { session } from '@/features/auth/session';
import { Route as rootRoute } from '@/routes/__root';

/**
 * L'error boundary di radice, visto dal caso che esiste per coprire: una rotta
 * **pubblica** che lancia in render, cioè fuori dal gate e dal suo boundary.
 *
 * La rotta che esplode è dichiarata qui e non nell'app: serve a provocare il
 * guasto, non è una pagina del prodotto. Senza `errorComponent` di radice
 * TanStack non monta alcun boundary (`Match.tsx`: `routeErrorComponent ?
 * CatchBoundary : SafeFragment`), l'eccezione esce dal `RouterProvider` e React
 * smonta l'albero: la pagina bianca.
 */

const BOOM = 'Esplosione in render';

const boomRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/esplode',
  component: () => {
    throw new Error(BOOM);
  }
});

describe('error boundary di radice', () => {
  test('una rotta pubblica che lancia in render mostra il boundary, non una pagina bianca', async () => {
    // Arrange
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([boomRoute]),
      context: { queryClient, session },
      history: createMemoryHistory({ initialEntries: ['/esplode'] })
    });

    // Act
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    // Assert — una resa visibile, e un modo per uscirne
    expect(
      await screen.findByRole('heading', { name: 'Qualcosa è andato storto' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Riprova' })).toBeInTheDocument();
  });
});
