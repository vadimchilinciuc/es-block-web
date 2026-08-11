import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import { clanKeys, squadKeys } from '@/features/clans/queries';
import type { Clan, Squad } from '@/features/clans/queries';
import { api, unwrap } from '@/lib/api/client';
import type { paths } from '@/lib/api/schema';

/**
 * Le scritture di clan e squad — FE-M2b.
 *
 * **Tutte pessimistiche, nessun optimistic update.** Le regole che decidono se
 * un'azione riesce stanno nel backend e non sono replicate qui: il cooldown di
 * 14 giorni, l'una-squad-per-gioco, chi può invitare. Un aggiornamento
 * ottimistico dovrebbe indovinare l'esito di regole che il client non conosce,
 * e mostrerebbe per un istante uno stato che il backend sta per rifiutare —
 * il caso peggiore è proprio quello in cui l'utente ha più bisogno di capire.
 * Quindi: si chiama, si aspetta, e solo sul `200` si invalida.
 */

const CLANS_PATH = '/api/public/v1/clans';
const CLAN_SQUADS_PATH = '/api/public/v1/clans/{clanId}/squads';
const INVITE_PATH = '/api/public/v1/squads/{squadId}/invite';
const REQUEST_PATH = '/api/public/v1/squads/{squadId}/request';
const RESPOND_PATH = '/api/public/v1/squads/{squadId}/respond';
const LEAVE_PATH = '/api/public/v1/squads/{squadId}/leave';
const KICK_PATH = '/api/public/v1/squads/{squadId}/kick';
const TRANSFER_PATH = '/api/public/v1/squads/{squadId}/transfer-leadership';

/** I corpi li definisce il contratto, non queste righe (`ADR-002`). */
type JsonBody<P extends keyof paths> = paths[P] extends {
  post: { requestBody: { content: { 'application/json': infer B } } };
}
  ? B
  : never;

export type NewClan = JsonBody<typeof CLANS_PATH>;
export type NewSquad = JsonBody<typeof CLAN_SQUADS_PATH>;
export type InviteBody = JsonBody<typeof INVITE_PATH>;
export type RespondBody = JsonBody<typeof RESPOND_PATH>;
export type KickBody = JsonBody<typeof KICK_PATH>;
export type TransferBody = JsonBody<typeof TRANSFER_PATH>;

/**
 * Dopo un'azione di membership si invalidano **due** chiavi: la squad, e il
 * clan che la contiene.
 *
 * La seconda serve perché `SquadSummary.membersCount` vive nella lista del clan
 * — `['clans','detail',id,'squads',…]` — e quell'annidamento sta *sotto* la
 * chiave del clan, non sotto quella della squad: invalidare `squadKeys.detail`
 * non la sfiora. Il regalo del task scorso funziona nell'altra direzione.
 *
 * Si invalidano entrambe per **ogni** azione, anche per quelle che il
 * conteggio non lo toccano (un invito aggiunge un `pending`, non un membro).
 * Distinguere caso per caso vorrebbe dire scrivere qui quali azioni cambiano
 * la composizione di una squad — cioè una regola di dominio, esattamente ciò
 * che il principio di FE-M2 dice di lasciare al backend. Il prezzo è il
 * refetch di una lista corta; il prezzo dell'alternativa è un conteggio
 * sbagliato a schermo il giorno che il backend cambia idea.
 */
function invalidateAround(queryClient: QueryClient, squad: Squad): void {
  void queryClient.invalidateQueries({ queryKey: squadKeys.detail(squad.id) });
  void queryClient.invalidateQueries({
    queryKey: clanKeys.detail(squad.clanId)
  });
}

/** Crea un clan. L'autore ne diventa proprietario: non serve alcun ruolo. */
export function useCreateClan() {
  const queryClient = useQueryClient();

  return useMutation<Clan, Error, NewClan>({
    mutationFn: (body) => unwrap(api.POST(CLANS_PATH, { body })),
    onSuccess: () => {
      // Solo gli elenchi: un clan nuovo non ha un dettaglio in cache da
      // rinfrescare, e la pagina ci naviga con l'id della risposta.
      void queryClient.invalidateQueries({ queryKey: clanKeys.lists });
    }
  });
}

/**
 * Crea una squad dentro un clan. Solo il proprietario del clan, e l'autore
 * diventa leader e primo membro.
 *
 * Qui basta invalidare il **clan**: la lista delle sue squad è annidata sotto
 * quella chiave, quindi si rinfresca da sé.
 */
export function useCreateSquad(clanId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, NewSquad>({
    mutationFn: (body) =>
      unwrap(
        api.POST(CLAN_SQUADS_PATH, { params: { path: { clanId } }, body })
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: clanKeys.detail(clanId) });
    }
  });
}

/** Il leader invita un giocatore, per id di profilo. */
export function useInviteToSquad(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, InviteBody>({
    mutationFn: (body) =>
      unwrap(api.POST(INVITE_PATH, { params: { path: { squadId } }, body })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}

/**
 * Chiede di entrare. Nessun corpo: il richiedente è il titolare del token.
 *
 * È l'azione su cui il `409` di cooldown arriva più spesso, ed è **sempre**
 * offerta a chi non è nella squad: il client non sa se un cooldown è attivo, e
 * nascondere il bottone per una regola che non conosce significherebbe far
 * sparire l'unica strada senza dire perché.
 */
export function useRequestToJoin(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, void>({
    mutationFn: () =>
      unwrap(api.POST(REQUEST_PATH, { params: { path: { squadId } } })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}

/**
 * Accetta o rifiuta. Chi risponde lo deduce il backend dal tipo della voce in
 * sospeso: un invito lo accetta l'invitato, una richiesta il leader — che
 * indica quale con `playerId`.
 */
export function useRespondToPending(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, RespondBody>({
    mutationFn: (body) =>
      unwrap(api.POST(RESPOND_PATH, { params: { path: { squadId } }, body })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}

/**
 * Lascia la squad. Genera un cooldown di 14 giorni su quel gioco, e se chi esce
 * è l'ultimo membro la squad si scioglie: è irreversibile, e la pagina lo
 * chiede due volte prima di arrivare qui.
 */
export function useLeaveSquad(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, void>({
    mutationFn: () =>
      unwrap(api.POST(LEAVE_PATH, { params: { path: { squadId } } })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}

/** Il leader espelle un membro. Ai fini del cooldown vale come un'uscita. */
export function useKickFromSquad(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, KickBody>({
    mutationFn: (body) =>
      unwrap(api.POST(KICK_PATH, { params: { path: { squadId } }, body })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}

/** Il leader passa la leadership a un altro membro. */
export function useTransferLeadership(squadId: string) {
  const queryClient = useQueryClient();

  return useMutation<Squad, Error, TransferBody>({
    mutationFn: (body) =>
      unwrap(api.POST(TRANSFER_PATH, { params: { path: { squadId } }, body })),
    onSuccess: (squad) => invalidateAround(queryClient, squad)
  });
}
