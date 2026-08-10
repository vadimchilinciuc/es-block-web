import type { QueryClient } from '@tanstack/react-query';
import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';

import { AppShell } from '@/components/AppShell';
import type { SessionApi } from '@/features/auth/session';

/** Contesto disponibile a ogni loader di rotta. */
export interface RouterContext {
  queryClient: QueryClient;
  /** La sessione passa di qui: `beforeLoad` gira fuori dal render. */
  session: SessionApi;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound
});

function RootLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function NotFound() {
  return (
    <div className="p-6 text-center">
      <h1 className="text-xl font-semibold">Pagina non trovata</h1>
      <p className="mt-2 text-muted">
        L&apos;indirizzo non corrisponde a nessuna sezione dell&apos;app.
      </p>
    </div>
  );
}
