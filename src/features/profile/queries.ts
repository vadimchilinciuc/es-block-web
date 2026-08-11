import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/lib/api/client';
import type { components, paths } from '@/lib/api/schema';

/**
 * Il profilo dell'utente autenticato: lettura, aggiornamento, cancellazione.
 * `/profile` è una risorsa singleton — è il profilo di chi ha in mano il token,
 * e non esiste una variante «profilo di un altro» da questo percorso.
 */

/** Il percorso, dichiarato una volta sola. */
const PROFILE_PATH = '/api/public/v1/profile';

export type UserProfile = components['schemas']['UserProfile'];

/** I campi aggiornabili li decide il contratto, non questa pagina. */
export type ProfileUpdate =
  paths[typeof PROFILE_PATH]['put']['requestBody']['content']['application/json'];

/**
 * Chiave stabile: una costante, non un letterale ricostruito a ogni chiamata.
 * È un array anche se ha un elemento solo, perché è così che si estende
 * (`['profile', id]`) senza invalidare quello che c'era prima.
 */
export const PROFILE_QUERY_KEY = ['profile'] as const;

/**
 * `enabled` serve alle pagine **pubbliche**, che vogliono sapere chi guarda
 * solo se c'è qualcuno da chiedere: `GET /profile` senza token è un `401`, e
 * chiamarla da anonimo produrrebbe un errore per una domanda a cui si conosce
 * già la risposta. Dentro il gate si omette, e vale `true`.
 */
export function useProfile(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: PROFILE_QUERY_KEY,
    queryFn: () => unwrap(api.GET(PROFILE_PATH)),
    enabled: options.enabled ?? true
  });
}

/**
 * Salvataggio del profilo. Il `200` porta il profilo aggiornato **per intero**:
 * si scrive quello in cache e si evita il refetch, che chiederebbe al backend
 * un dato che ha appena finito di mandare.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation<UserProfile, Error, ProfileUpdate>({
    mutationFn: (body) => unwrap(api.PUT(PROFILE_PATH, { body })),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
    }
  });
}

/**
 * Cancellazione dell'account: `204`, nessun corpo. Chiudere la sessione e
 * svuotare la cache **non** avviene qui — lo fa la pagina, che è anche l'unica
 * a sapere dove mandare l'utente dopo.
 */
export function useDeleteProfile() {
  return useMutation<void, Error, void>({
    mutationFn: async () => {
      await unwrap(api.DELETE(PROFILE_PATH));
    }
  });
}
