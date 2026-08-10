import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/lib/api/errors';

/**
 * Client unico di TanStack Query, condiviso da router e componenti.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Su mobile la rete cade e torna: un refetch al rientro in foreground è
      // il comportamento atteso, un refetch a ogni focus di finestra no.
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Un 4xx non migliora riprovando: è la richiesta a essere sbagliata,
        // e su 401 il retry mangia solo il rate limit del backend.
        if (error instanceof ApiError && error.statusCode < 500) return false;
        return failureCount < 2;
      }
    },
    mutations: {
      // Una mutation ripetuta in automatico può duplicare un'iscrizione o un
      // upload: si riprova a mano, con l'utente che sa cosa sta rifacendo.
      retry: false
    }
  }
});
