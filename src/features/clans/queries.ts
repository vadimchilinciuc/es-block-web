import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

/**
 * Lettura di clan e squad. Un dominio solo, un file solo: nel backend clan e
 * squad stanno insieme (`ADR-003-clan-squad`, `ADR-005-membership`), e la squad
 * non esiste fuori dal clan che la contiene. Le azioni di scrittura — invito,
 * richiesta, risposta, uscita — arrivano con FE-M2b e vivono qui accanto, così
 * condividono il namespace delle chiavi che serve per invalidare.
 *
 * **Solo lettura, e solo ciò che il contratto offre.** Le squad di un clan si
 * elencano da `GET /clans/{clanId}/squads`, che dà `SquadSummary`: nome, gioco,
 * piattaforma e **quante** persone, mai chi. Per la formazione serve
 * `GET /squads/{squadId}`, che è autenticata. Vedi il README di questa cartella.
 */

const CLANS_PATH = '/api/public/v1/clans';
const CLAN_DETAIL_PATH = '/api/public/v1/clans/{clanId}';
const CLAN_SQUADS_PATH = '/api/public/v1/clans/{clanId}/squads';
const SQUAD_DETAIL_PATH = '/api/public/v1/squads/{squadId}';

export type Clan = components['schemas']['Clan'];
export type ClanPage = components['schemas']['ClanPage'];
export type Squad = components['schemas']['Squad'];
export type SquadSummary = components['schemas']['SquadSummary'];

/** Un elemento di `Squad.pending`: un invito o una richiesta in attesa. */
export type SquadPending = Squad['pending'][number];

/** Un elemento di `Squad.members`: `{ userId, username? }`. */
export type SquadMember = Squad['members'][number];

export type Game = Squad['game'];
export type Platform = Squad['platform'];

/**
 * I giochi e le piattaforme come li enumera il contratto, con l'etichetta da
 * mostrare — `rocket-league` è un valore dell'API, «Rocket League» è ciò che si
 * legge.
 *
 * Sono `Record<Game, string>` e non array **per costruzione**: un `Record` su
 * un'unione è esaustivo, quindi il giorno che il backend aggiunge un gioco
 * questo file smette di compilare. Un array di stringhe accetterebbe la
 * dimenticanza in silenzio, e il gioco nuovo semplicemente non comparirebbe
 * nella tendina.
 */
export const GAME_LABELS: Record<Game, string> = {
  valorant: 'Valorant',
  lol: 'League of Legends',
  cs2: 'Counter-Strike 2',
  warzone: 'Warzone',
  fifa: 'FIFA',
  'rocket-league': 'Rocket League'
};

export const PLATFORM_LABELS: Record<Platform, string> = {
  PC: 'PC',
  Xbox: 'Xbox',
  PlayStation: 'PlayStation'
};

export const GAMES = Object.keys(GAME_LABELS) as Game[];
export const PLATFORMS = Object.keys(PLATFORM_LABELS) as Platform[];

/**
 * Come si chiama una persona a schermo.
 *
 * `username` è **opzionale** nel contratto: il backend lo omette quando non
 * riesce a risolvere il profilo, invece di inventare un valore al suo posto. Il
 * ripiego è l'`userId`, che c'è sempre — meno leggibile di un nome, ma è pur
 * sempre l'identità di qualcuno, e permette di riconoscerlo fra le righe.
 *
 * Una stringa vuota o di soli spazi conta come assente: renderebbe una riga
 * senza testo, cioè una persona invisibile in un elenco di persone.
 */
export function displayName(person: {
  userId: string;
  username?: string;
}): string {
  const name = person.username?.trim();
  return name === undefined || name === '' ? person.userId : name;
}

/**
 * Quanti clan per pagina. Il contratto accetta `limit` fra 1 e 100 e risponde
 * `400` fuori intervallo (`API_CONVENTIONS.md` §2): il valore si dichiara qui
 * una volta, non si sparge nelle pagine.
 */
export const CLANS_PAGE_SIZE = 20;

/**
 * Quante squad per pagina nel dettaglio di un clan. Più basso dell'elenco dei
 * clan di proposito: è una **sezione** dentro una pagina, non la pagina intera,
 * e venti righe la allungherebbero fino a nascondere tutto il resto.
 */
export const CLAN_SQUADS_PAGE_SIZE = 10;

/** La prima pagina secondo il contratto: `page` è 1-based, non 0-based. */
export const FIRST_PAGE = 1;

/**
 * Chiavi di cache scritte per esteso, nel file che le usa.
 *
 * `ADR-002` sceglie `openapi-typescript` + `openapi-fetch` invece di un
 * generatore di hook proprio perché le chiavi restino una decisione visibile:
 * quando FE-M2b dovrà invalidare una squad dopo un invito, deve poter leggere
 * da qui quale chiave tocca, senza inseguirla dentro un file generato.
 *
 * Sono gerarchiche: `['clans']` invalida tutto il dominio, `['clans', 'list']`
 * solo gli elenchi, `['clans', 'detail', id]` un clan solo.
 */
export const clanKeys = {
  all: ['clans'] as const,
  lists: ['clans', 'list'] as const,
  list: (page: number, limit: number) =>
    ['clans', 'list', { page, limit }] as const,
  detail: (clanId: string) => ['clans', 'detail', clanId] as const,
  squads: (clanId: string, page: number, limit: number) =>
    ['clans', 'detail', clanId, 'squads', { page, limit }] as const
};

export const squadKeys = {
  all: ['squads'] as const,
  detail: (squadId: string) => ['squads', 'detail', squadId] as const
};

/**
 * L'elenco paginato dei clan.
 *
 * `keepPreviousData` tiene a schermo la pagina precedente mentre arriva la
 * successiva: senza, ogni cambio di pagina svuoterebbe la lista e la
 * rimonterebbe: il contenuto salta, e su un telefono si perde il segno.
 */
export function useClans(page: number, limit: number = CLANS_PAGE_SIZE) {
  return useQuery({
    queryKey: clanKeys.list(page, limit),
    queryFn: () =>
      unwrap(api.GET(CLANS_PATH, { params: { query: { page, limit } } })),
    placeholderData: keepPreviousData
  });
}

/**
 * Il dettaglio di un clan. Un `clanId` malformato è un `400`, uno inesistente
 * un `404`: il backend li distingue di proposito (`schema.d.ts`, descrizione
 * della rotta), e la pagina può quindi dire cose diverse.
 */
export function useClan(clanId: string) {
  return useQuery({
    queryKey: clanKeys.detail(clanId),
    queryFn: () =>
      unwrap(api.GET(CLAN_DETAIL_PATH, { params: { path: { clanId } } }))
  });
}

/**
 * Le squad **attive** di un clan, paginate. Pubblica come il clan che le
 * contiene, e volutamente povera: `SquadSummary` non porta `members`, `pending`
 * né `leaderId` — una vetrina dice quante persone, non quali.
 *
 * `keepPreviousData` per lo stesso motivo dell'elenco dei clan: la sezione sta
 * in fondo a una pagina di dettaglio, e senza, ogni cambio di pagina la
 * svuoterebbe facendo saltare in alto tutto ciò che le sta sopra.
 */
export function useClanSquads(
  clanId: string,
  page: number,
  limit: number = CLAN_SQUADS_PAGE_SIZE
) {
  return useQuery({
    queryKey: clanKeys.squads(clanId, page, limit),
    queryFn: () =>
      unwrap(
        api.GET(CLAN_SQUADS_PATH, {
          params: { path: { clanId }, query: { page, limit } }
        })
      ),
    placeholderData: keepPreviousData
  });
}

/** Il dettaglio di una squad, con formazione e richieste in attesa. */
export function useSquad(squadId: string) {
  return useQuery({
    queryKey: squadKeys.detail(squadId),
    queryFn: () =>
      unwrap(api.GET(SQUAD_DETAIL_PATH, { params: { path: { squadId } } }))
  });
}

/**
 * Quante pagine copre un totale. È `1` anche quando non c'è niente: una lista
 * vuota è «pagina 1 di 1», non «pagina 1 di 0».
 */
export function pageCount(total: number, limit: number): number {
  if (limit <= 0) return FIRST_PAGE;
  return Math.max(FIRST_PAGE, Math.ceil(total / limit));
}
