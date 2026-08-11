import type { QueryClient } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';
import {
  Outlet,
  createRootRouteWithContext,
  useRouter
} from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { useEffect } from 'react';

import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/Button';
import { onLogout } from '@/features/auth/session';
import type { SessionApi } from '@/features/auth/session';

/** Contesto disponibile a ogni loader di rotta. */
export interface RouterContext {
  queryClient: QueryClient;
  /** La sessione passa di qui: `beforeLoad` gira fuori dal render. */
  session: SessionApi;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  errorComponent: RootError,
  notFoundComponent: NotFound
});

function RootLayout() {
  const queryClient = useQueryClient();

  // Il logout *forzato* (refresh che risponde 401) avviene fuori dal render,
  // dove un hook non è raggiungibile: la sessione lo annuncia, e qui — dove il
  // `QueryClient` è a portata — si svuota la cache. I dati personali non
  // sopravvivono alla sessione nemmeno quando a chiuderla non è l'utente.
  useEffect(() => onLogout(() => queryClient.clear()), [queryClient]);

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

/**
 * L'ultima rete: raccoglie ciò che nessun boundary più interno ha raccolto —
 * le rotte pubbliche e tutto ciò che sta fuori dal gate. Senza, un'eccezione in
 * render smonta l'albero e lascia una pagina bianca.
 *
 * Non sostituisce quello di `_auth.tsx`, che è più interno e più informato:
 * lì si sa che l'errore riguarda la verifica della sessione, qui no.
 */
function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10">
      <h1 className="text-xl font-semibold">Qualcosa è andato storto</h1>
      <p className="text-muted">
        La pagina non è stata caricata. Il dato non è perso: si può riprovare.
      </p>
      <p className="text-sm text-muted">{error.message}</p>
      <Button
        tone="ghost"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Riprova
      </Button>
    </div>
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
