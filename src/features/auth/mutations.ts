import { useMutation, useQueryClient } from '@tanstack/react-query';

import { login, logout } from '@/features/auth/session';
import type { LoginCredentials } from '@/features/auth/session';
import { AUTH_PATHS, api, unwrap } from '@/lib/api/client';
import type { paths } from '@/lib/api/schema';

/**
 * Le mutation di autenticazione. I componenti passano di qui e non toccano né
 * `api` né lo store: la pagina compone, la feature sa *cosa succede dopo*.
 */

/** Il corpo della registrazione lo definisce il contratto (`ADR-002`). */
export type RegisterCredentials =
  paths[typeof AUTH_PATHS.register]['post']['requestBody']['content']['application/json'];

/**
 * Come è finita una registrazione.
 *
 * La distinzione non è un dettaglio: il `201` **non porta token** (README di
 * `features/auth`), quindi il login è una seconda richiesta che può fallire per
 * conto suo. Se fallisce, l'account **esiste comunque** — trattarlo come un
 * errore di registrazione manderebbe l'utente a registrarsi di nuovo, dove
 * incasserebbe un `409` sul proprio stesso account.
 */
export type RegisterOutcome =
  { kind: 'authenticated' } | { kind: 'created-not-authenticated' };

/**
 * Registrazione e accesso, concatenati: due richieste che per l'utente sono un
 * gesto solo. L'errore del `register` risale (è un fallimento vero); quello del
 * `login` che segue no, e diventa un esito.
 */
export function useRegister() {
  return useMutation<RegisterOutcome, Error, RegisterCredentials>({
    mutationFn: async (credentials) => {
      await unwrap(api.POST(AUTH_PATHS.register, { body: credentials }));

      try {
        await login({
          email: credentials.email,
          password: credentials.password
        });
        return { kind: 'authenticated' };
      } catch {
        // Volutamente senza rilancio, e **non** silenziato: l'esito risale al
        // chiamante, che porta l'utente al login con il messaggio giusto.
        return { kind: 'created-not-authenticated' };
      }
    }
  });
}

/** Accesso. L'errore risale intatto: il `401` lo interpreta la pagina. */
export function useLogin() {
  return useMutation<void, Error, LoginCredentials>({
    mutationFn: (credentials) => login(credentials)
  });
}

/**
 * Uscita dalla sessione.
 *
 * **Decisione presa in FE-M1b**: al logout la cache di TanStack Query si
 * svuota. Il profilo di chi esce non deve restare in memoria e comparire per un
 * istante a chi entra dopo, sullo stesso dispositivo — e su una PWA installata
 * il «dispositivo condiviso» è la norma, non l'eccezione.
 */
export function useLogout(): () => void {
  const queryClient = useQueryClient();

  return () => {
    logout();
    queryClient.clear();
  };
}
