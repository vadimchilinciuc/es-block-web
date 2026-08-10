import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRouter
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { session } from '@/features/auth/session';
import { routeTree } from '@/routeTree.gen';

/** Query client isolato: la cache non deve attraversare i test. */
function buildTestRouter(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });

  const router = createRouter({
    routeTree,
    context: { queryClient, session },
    history: createMemoryHistory({ initialEntries: [initialPath] })
  });

  return { router, queryClient };
}

describe('avvio applicazione', () => {
  test('la rotta / monta il layout e mostra la pagina segnaposto', async () => {
    // Arrange
    const { router, queryClient } = buildTestRouter('/');

    // Act
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ES-BLOCK' })
    ).toBeInTheDocument();
  });

  test('un percorso inesistente mostra la pagina di not found, non una pagina bianca', async () => {
    // Arrange
    const { router, queryClient } = buildTestRouter('/rotta-che-non-esiste');

    // Act
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Pagina non trovata' })
    ).toBeInTheDocument();
  });
});
