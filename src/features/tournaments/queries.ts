import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

/**
 * Lettura dei tornei — FE-M3a.
 *
 * Elenco e dettaglio sono **pubblici** (`security: []`): sono le pagine vetrina
 * del go-to-market (`ADR-001`), e un link condiviso deve aprirsi senza login.
 * Le azioni — creare, iscrivere, avviare, registrare un risultato — e lo
 * storico degli eventi, che è autenticato, sono FE-M3b.
 */

const TOURNAMENTS_PATH = '/api/public/v1/tournaments';
const TOURNAMENT_DETAIL_PATH = '/api/public/v1/tournaments/{tournamentId}';

export type Tournament = components['schemas']['Tournament'];
export type TournamentPage = components['schemas']['TournamentPage'];
export type Bracket = components['schemas']['Bracket'];
export type BracketNode = Bracket[number];
export type TournamentParticipant = Tournament['participants'][number];
export type TournamentStatus = Tournament['status'];
export type PrizeScheme = Tournament['prizeScheme'];

/**
 * Quanti tornei per pagina. Il contratto accetta `limit` fra 1 e 100 e risponde
 * `400` fuori intervallo: il valore si dichiara qui, non si sparge nelle pagine.
 */
export const TOURNAMENTS_PAGE_SIZE = 20;

/** La prima pagina secondo il contratto: `page` è 1-based. */
export const FIRST_PAGE = 1;

/**
 * I filtri che la rotta accetta, e **solo** quelli: `page`, `limit`, `status`,
 * `game`. Niente ricerca per nome, niente ordinamento — offrirli qui vorrebbe
 * dire filtrare la sola pagina corrente, che è una bugia.
 */
export interface TournamentFilters {
  status?: TournamentStatus | undefined;
  game?: Tournament['game'] | undefined;
}

/**
 * Chiavi gerarchiche, come in `features/clans`: `['tournaments']` invalida il
 * dominio, `['tournaments','list']` gli elenchi, `['tournaments','detail',id]`
 * un torneo solo. I filtri entrano nella chiave della lista, altrimenti due
 * filtri diversi si sovrascriverebbero in cache.
 */
export const tournamentKeys = {
  all: ['tournaments'] as const,
  lists: ['tournaments', 'list'] as const,
  list: (page: number, limit: number, filters: TournamentFilters) =>
    [
      'tournaments',
      'list',
      { page, limit, status: filters.status, game: filters.game }
    ] as const,
  detail: (tournamentId: string) =>
    ['tournaments', 'detail', tournamentId] as const,
  // Annidata sotto il torneo: invalidare il torneo rinfresca anche la sua
  // cronaca, che è quasi sempre ciò che si vuole dopo un'azione.
  events: (tournamentId: string, page: number, limit: number) =>
    ['tournaments', 'detail', tournamentId, 'events', { page, limit }] as const
};

/**
 * L'elenco paginato e filtrato.
 *
 * `keepPreviousData` copre **due** transizioni, non una: il cambio pagina e il
 * cambio filtro. Senza, selezionare «Valorant» svuoterebbe la lista e la
 * rimonterebbe — e su una pagina fatta per essere sfogliata, ogni filtro
 * proverebbe la sensazione di aver rotto qualcosa.
 */
export function useTournaments(
  page: number,
  filters: TournamentFilters = {},
  limit: number = TOURNAMENTS_PAGE_SIZE
) {
  return useQuery({
    queryKey: tournamentKeys.list(page, limit, filters),
    queryFn: () =>
      unwrap(
        api.GET(TOURNAMENTS_PATH, {
          params: {
            // I filtri assenti **non** si mandano: `status: undefined` in
            // query diventerebbe `status=` — una stringa vuota che il
            // contratto rifiuta con un 400, invece di intendere «tutti».
            query: {
              page,
              limit,
              ...(filters.status === undefined
                ? {}
                : { status: filters.status }),
              ...(filters.game === undefined ? {} : { game: filters.game })
            }
          }
        })
      ),
    placeholderData: keepPreviousData
  });
}

/**
 * Il dettaglio di un torneo. Un `tournamentId` malformato è un `400`, uno
 * inesistente un `404`: il backend li distingue, e la pagina può dire cose
 * diverse.
 */
export function useTournament(tournamentId: string) {
  return useQuery({
    queryKey: tournamentKeys.detail(tournamentId),
    queryFn: () =>
      unwrap(
        api.GET(TOURNAMENT_DETAIL_PATH, {
          params: { path: { tournamentId } }
        })
      )
  });
}

/**
 * Le etichette italiane degli stati. `Record` sull'unione, quindi **esaustivo
 * per costruzione**: se il backend aggiunge uno stato, questo file smette di
 * compilare invece di mostrare il valore grezzo a schermo.
 */
export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: 'In preparazione',
  registration: 'Iscrizioni aperte',
  in_progress: 'In corso',
  completed: 'Concluso',
  cancelled: 'Annullato'
};

export const TOURNAMENT_STATUSES = Object.keys(
  STATUS_LABELS
) as TournamentStatus[];

/**
 * Gli eventi dello storico, a parole. `Record` sull'unione come gli stati:
 * un tipo nuovo nel contratto rompe il typecheck invece di comparire grezzo
 * dentro una cronaca che qualcuno legge per decidere su una contestazione.
 */
export type TournamentEventType =
  components['schemas']['TournamentEvent']['type'];

export const EVENT_LABELS: Record<TournamentEventType, string> = {
  created: 'Torneo creato',
  registration_opened: 'Iscrizioni aperte',
  squad_registered: 'Squad iscritta',
  squad_withdrawn: 'Squad ritirata',
  referee_assigned: 'Arbitro assegnato',
  started: 'Torneo avviato',
  match_result_recorded: 'Risultato registrato',
  match_result_corrected: 'Risultato corretto',
  completed: 'Torneo concluso',
  payout_anomaly: 'Anomalia nel pagamento',
  cancelled: 'Torneo annullato'
};

/**
 * L'unico evento che non è cronaca ma **allarme**: una discrepanza sul
 * montepremi, che solo un Admin può sanare (`ADR-007` D3). Si rende in tono
 * `danger` e **senza azioni** — un bottone accanto prometterebbe un rimedio che
 * il frontend non ha.
 */
export const PAYOUT_ANOMALY: TournamentEventType = 'payout_anomaly';

/** Come si divide il montepremi, detto a parole invece che con un enum. */
export const PRIZE_SCHEME_LABELS: Record<PrizeScheme, string> = {
  winner_takes_all: 'Il vincitore prende tutto',
  split_70_30: '70/30 tra primo e secondo'
};

/**
 * Il prezzo del biglietto. **`0` è «Gratuito», non «0 token»**: il contratto
 * dice che un torneo gratuito non muove denaro (`ADR-007` D6), e scriverlo come
 * una cifra lo farebbe sembrare un prezzo che per caso vale zero.
 */
export function ticketPriceLabel(ticketPrice: number): string {
  return ticketPrice === 0 ? 'Gratuito' : `${ticketPrice} token`;
}

/**
 * L'etichetta con cui una squad compare a schermo.
 *
 * **Il contratto non dà i nomi**: `participants[].squadId` e i nodi del
 * bracket portano solo id, e `GET /squads/{id}` è autenticata — su una pagina
 * pubblica non c'è modo di risolverli. Si mostra una forma corta, con l'id
 * intero disponibile nel `title`, invece di ventiquattro caratteri esadecimali
 * che riempiono una casella del tabellone senza dire niente. La lacuna è
 * registrata nel tracker come dipendenza verso il backend.
 */
const SHORT_ID_LENGTH = 6;

export function squadLabel(squadId: string): string {
  return squadId.length <= SHORT_ID_LENGTH
    ? squadId
    : `…${squadId.slice(-SHORT_ID_LENGTH)}`;
}
