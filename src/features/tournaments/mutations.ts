import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import { tournamentKeys } from '@/features/tournaments/queries';
import type { Tournament } from '@/features/tournaments/queries';
import { walletKeys } from '@/features/wallet/queries';
import { api, unwrap } from '@/lib/api/client';
import type { components, paths } from '@/lib/api/schema';

/**
 * Le scritture dei tornei — FE-M3b.
 *
 * **Pessimistiche**, come in FE-M2b e per le stesse ragioni: le regole che
 * decidono l'esito stanno nel backend — chi può inserire un risultato, se un
 * saldo basta, se una correzione è ancora ammessa — e indovinarle qui vorrebbe
 * dire mostrare per un istante uno stato che sta per essere rifiutato.
 */

const TOURNAMENTS_PATH = '/api/public/v1/tournaments';
const OPEN_REGISTRATION_PATH =
  '/api/public/v1/tournaments/{tournamentId}/open-registration';
const REGISTER_PATH = '/api/public/v1/tournaments/{tournamentId}/register';
const WITHDRAW_PATH = '/api/public/v1/tournaments/{tournamentId}/withdraw';
const START_PATH = '/api/public/v1/tournaments/{tournamentId}/start';
const RESULT_PATH =
  '/api/public/v1/tournaments/{tournamentId}/matches/{matchRef}/result';
const CORRECT_PATH =
  '/api/public/v1/tournaments/{tournamentId}/matches/{matchRef}/correct';
const ASSIGN_REFEREE_PATH =
  '/api/public/v1/tournaments/{tournamentId}/assign-referee';
const CANCEL_PATH = '/api/public/v1/tournaments/{tournamentId}/cancel';
const EVENTS_PATH = '/api/public/v1/tournaments/{tournamentId}/events';

/** I corpi li definisce il contratto, non queste righe (`ADR-002`). */
type JsonBody<P extends keyof paths> = paths[P] extends {
  post: { requestBody: { content: { 'application/json': infer B } } };
}
  ? B
  : never;

export type NewTournament = JsonBody<typeof TOURNAMENTS_PATH>;
export type RegisterBody = JsonBody<typeof REGISTER_PATH>;
export type WithdrawBody = JsonBody<typeof WITHDRAW_PATH>;
export type ResultBody = JsonBody<typeof RESULT_PATH>;
export type AssignRefereeBody = JsonBody<typeof ASSIGN_REFEREE_PATH>;
export type CancelBody = JsonBody<typeof CANCEL_PATH>;

export type TournamentEvent = components['schemas']['TournamentEvent'];

/**
 * `matchRef` nel percorso è `round-matchIndex` — il contratto lo vincola con
 * `^[0-9]{1,3}-[0-9]{1,3}$`, e i nodi del bracket portano esattamente quei due
 * numeri. Si compone qui, una volta sola, invece che con un template sparso in
 * pagina: è l'unico punto in cui l'ordine dei due numeri può essere sbagliato.
 */
export function matchRefOf(node: {
  round: number;
  matchIndex: number;
}): string {
  return `${node.round}-${node.matchIndex}`;
}

/**
 * Dopo una scrittura si invalida **il torneo** — la risposta lo porta già
 * intero, ma un `setQueryData` scriverebbe in cache un dato che vale solo per
 * chi ha fatto l'azione, mentre un `start` cambia la pagina per tutti — e
 * **gli elenchi**, perché stato e montepremi compaiono anche lì.
 */
function invalidateTournament(
  queryClient: QueryClient,
  tournamentId: string
): void {
  void queryClient.invalidateQueries({
    queryKey: tournamentKeys.detail(tournamentId)
  });
  void queryClient.invalidateQueries({ queryKey: tournamentKeys.lists });
}

/**
 * …e il portafoglio, **solo** dove il denaro si è mosso per mano di chi sta
 * guardando: iscrizione e ritiro. Non dopo un risultato: il payout lo fa il
 * backend quando la finale si decide, e chi ha la pagina del wallet aperta lo
 * vedrà al proprio refetch (FE-M4). Invalidare qui il saldo di chi arbitra
 * sarebbe una richiesta in più per un dato che non è cambiato.
 */
function invalidateWallet(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: walletKeys.all });
}

/** Crea un torneo. Nasce in `draft`: le iscrizioni si aprono a parte. */
export function useCreateTournament() {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, NewTournament>({
    mutationFn: (body) => unwrap(api.POST(TOURNAMENTS_PATH, { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tournamentKeys.lists });
    }
  });
}

/** `draft` → `registration`. Solo il creatore. */
export function useOpenRegistration(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, void>({
    mutationFn: () =>
      unwrap(
        api.POST(OPEN_REGISTRATION_PATH, { params: { path: { tournamentId } } })
      ),
    onSuccess: () => invalidateTournament(queryClient, tournamentId)
  });
}

/**
 * Iscrive una squad. **Il denaro si muove**: se il torneo ha un biglietto, il
 * leader lo paga qui, quindi il portafoglio va riletto.
 */
export function useRegisterSquad(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, RegisterBody>({
    mutationFn: (body) =>
      unwrap(
        api.POST(REGISTER_PATH, { params: { path: { tournamentId } }, body })
      ),
    onSuccess: () => {
      invalidateTournament(queryClient, tournamentId);
      invalidateWallet(queryClient);
    }
  });
}

/**
 * Ritira una squad iscritta. Il portafoglio si rilegge **comunque**, anche se
 * il contratto non dice se il biglietto torna indietro: se torna lo si vede, e
 * se non torna una lettura in più non ha fatto danni. È il caso in cui non
 * sapere costa meno che indovinare.
 */
export function useWithdrawSquad(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, WithdrawBody>({
    mutationFn: (body) =>
      unwrap(
        api.POST(WITHDRAW_PATH, { params: { path: { tournamentId } }, body })
      ),
    onSuccess: () => {
      invalidateTournament(queryClient, tournamentId);
      invalidateWallet(queryClient);
    }
  });
}

/** Avvia: sorteggio e tabellone. Servono almeno due iscritti. */
export function useStartTournament(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, void>({
    mutationFn: () =>
      unwrap(api.POST(START_PATH, { params: { path: { tournamentId } } })),
    onSuccess: () => invalidateTournament(queryClient, tournamentId)
  });
}

/**
 * Registra il vincitore di un match. Quando la finale è decisa il torneo passa
 * a `completed` **da solo**: non esiste una chiamata per chiuderlo.
 */
export function useRecordResult(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, { matchRef: string; body: ResultBody }>(
    {
      mutationFn: ({ matchRef, body }) =>
        unwrap(
          api.POST(RESULT_PATH, {
            params: { path: { tournamentId, matchRef } },
            body
          })
        ),
      onSuccess: () => invalidateTournament(queryClient, tournamentId)
    }
  );
}

/**
 * Corregge un risultato già registrato. Non modifica l'evento sbagliato: ne
 * aggiunge uno che lo cita. Ammessa solo finché nessun match a valle è deciso —
 * e quindi **mai sulla finale**, che chiude il torneo. Lo decide il backend con
 * un `409`, non questa funzione.
 */
export function useCorrectResult(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, { matchRef: string; body: ResultBody }>(
    {
      mutationFn: ({ matchRef, body }) =>
        unwrap(
          api.POST(CORRECT_PATH, {
            params: { path: { tournamentId, matchRef } },
            body
          })
        ),
      onSuccess: () => invalidateTournament(queryClient, tournamentId)
    }
  );
}

/**
 * Assegna un arbitro. **Assegnare il primo toglie al creatore** la possibilità
 * di inserire risultati: è una conseguenza che la pagina dice prima, perché
 * scoprirla dopo, con un `403` sul proprio torneo, sarebbe incomprensibile.
 */
export function useAssignReferee(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, AssignRefereeBody>({
    mutationFn: (body) =>
      unwrap(
        api.POST(ASSIGN_REFEREE_PATH, {
          params: { path: { tournamentId } },
          body
        })
      ),
    onSuccess: () => invalidateTournament(queryClient, tournamentId)
  });
}

/** Annulla. Da qualunque stato tranne `completed`. */
export function useCancelTournament(tournamentId: string) {
  const queryClient = useQueryClient();

  return useMutation<Tournament, Error, CancelBody>({
    mutationFn: (body) =>
      unwrap(
        api.POST(CANCEL_PATH, { params: { path: { tournamentId } }, body })
      ),
    onSuccess: () => {
      invalidateTournament(queryClient, tournamentId);
      // Un annullamento può restituire i biglietti: il contratto non lo dice,
      // e rileggere il saldo è il modo di non affermare niente di sbagliato.
      invalidateWallet(queryClient);
    }
  });
}

/**
 * Lo storico, paginato. **Non è pubblico**: lo leggono creatore, arbitri e
 * Admin, e a chiunque altro il backend risponde `403`. `enabled` evita di
 * chiederlo a chi i fatti del dato già escludono — ma il `403` resta gestito,
 * perché «i fatti» qui sono una deduzione del client e il backend è l'unico a
 * decidere davvero.
 */
export function useTournamentEvents(
  tournamentId: string,
  options: { enabled?: boolean; page?: number; limit?: number } = {}
) {
  const page = options.page ?? 1;
  const limit = options.limit ?? EVENTS_PAGE_SIZE;

  return useQuery({
    queryKey: tournamentKeys.events(tournamentId, page, limit),
    queryFn: () =>
      unwrap(
        api.GET(EVENTS_PATH, {
          params: { path: { tournamentId }, query: { page, limit } }
        })
      ),
    enabled: options.enabled ?? true
  });
}

export const EVENTS_PAGE_SIZE = 20;
