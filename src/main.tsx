import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createRouter } from '@tanstack/react-router';

import { session } from '@/features/auth/session';
import { queryClient } from '@/lib/query-client';
import { routeTree } from '@/routeTree.gen';
import '@/styles/index.css';

const router = createRouter({
  routeTree,
  context: { queryClient, session },
  defaultPreload: 'intent'
});

// Rende tipizzati `Link`, `useNavigate` e i parametri di rotta in tutta l'app.
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  // Se manca il nodo di mount non c'è recupero possibile: meglio un errore
  // esplicito che una pagina bianca senza spiegazione.
  throw new Error('Elemento #root non trovato in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
