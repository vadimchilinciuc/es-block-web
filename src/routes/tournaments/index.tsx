import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { Pagination } from '@/components/Pagination';
import { Select } from '@/components/Select';
import { useSessionState } from '@/features/auth/queries';
import { GAME_LABELS, GAMES } from '@/features/clans/queries';
import type { Game } from '@/features/clans/queries';
import {
  STATUS_LABELS,
  TOURNAMENT_STATUSES,
  ticketPriceLabel,
  useTournaments
} from '@/features/tournaments/queries';
import type {
  Tournament,
  TournamentFilters,
  TournamentStatus
} from '@/features/tournaments/queries';
import { formErrorMessage } from '@/lib/api/errors';
import { FIRST_PAGE, normalizePage, pageCount } from '@/lib/pagination';

/**
 * Elenco dei tornei — **pubblico**, `GET /tournaments` ha `security: []`.
 *
 * I filtri stanno **nell'indirizzo**, e non è una rifinitura: è il punto della
 * pagina. `/tournaments?status=registration&game=valorant` è il link che si
 * incolla in una chat per dire «ecco cosa c'è da giocare adesso», e deve
 * aprirsi identico a chi lo riceve, senza account (`ADR-001`).
 */

/** «Tutti» non è un valore del contratto: è l'assenza del filtro. */
const ANY = 'any';

interface TournamentsSearch {
  page: number;
  status?: TournamentStatus;
  game?: Game;
}

/**
 * Un valore che il contratto non conosce viene **scartato**, non passato al
 * backend: `?status=pippo` è un indirizzo storpiato, e deve dare l'elenco
 * completo, non un `400` a schermo.
 */
function normalizeStatus(raw: unknown): TournamentStatus | undefined {
  return TOURNAMENT_STATUSES.find((status) => status === raw);
}

function normalizeGame(raw: unknown): Game | undefined {
  return GAMES.find((game) => game === raw);
}

export const Route = createFileRoute('/tournaments/')({
  validateSearch: (search: Record<string, unknown>): TournamentsSearch => {
    const status = normalizeStatus(search['status']);
    const game = normalizeGame(search['game']);

    // I filtri assenti si **omettono** dall'oggetto invece di valere
    // `undefined`: con `exactOptionalPropertyTypes` sono due cose diverse, e
    // un `status: undefined` finirebbe nell'URL come parametro vuoto.
    return {
      page: normalizePage(search['page']),
      ...(status === undefined ? {} : { status }),
      ...(game === undefined ? {} : { game })
    };
  },
  component: TournamentsPage
});

function TournamentsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  /**
   * Si normalizza **di nuovo** qui, e non è una ripetizione per scrupolo:
   * verificato che TanStack Router **conserva i parametri sconosciuti** nella
   * search invece di sostituirla con ciò che `validateSearch` restituisce.
   * Con `?status=pippo` il valore grezzo arrivava fino alla query, e da lì al
   * backend, che avrebbe risposto `400` — cioè esattamente l'errore a schermo
   * che la normalizzazione doveva evitare. Il tipo dichiarato dalla rotta non
   * basta a impedirlo, perché a quel punto ha già mentito.
   */
  const page = normalizePage(search.page);
  const filters: TournamentFilters = {
    status: normalizeStatus(search.status),
    game: normalizeGame(search.game)
  };

  const tournaments = useTournaments(page, filters);

  function goToPage(next: number) {
    void navigate({
      search: (previous) => ({ ...previous, page: next })
    });
  }

  /**
   * Cambiare filtro riporta a **pagina 1**: restare a pagina 3 dopo aver
   * ristretto la ricerca porta quasi sempre oltre la fine dei risultati, cioè
   * a una schermata vuota che sembra «non c'è niente» invece di «hai saltato
   * l'inizio».
   *
   * Si ricostruisce la `search` intera invece di modificarne una chiave: un
   * filtro tolto va **omesso**, e con `exactOptionalPropertyTypes` scriverci
   * `undefined` sopra non è la stessa cosa che non scriverlo.
   */
  function applyFilters(next: TournamentFilters) {
    void navigate({
      search: () => ({
        page: FIRST_PAGE,
        ...(next.status === undefined ? {} : { status: next.status }),
        ...(next.game === undefined ? {} : { game: next.game })
      })
    });
  }

  if (tournaments.isPending) {
    return (
      <Layout filters={filters} onApply={applyFilters}>
        <p className="text-muted">Caricamento dei tornei…</p>
      </Layout>
    );
  }

  if (tournaments.isError) {
    return (
      <Layout filters={filters} onApply={applyFilters}>
        <FormAlert>{formErrorMessage(tournaments.error)}</FormAlert>
        <Button tone="ghost" onClick={() => void tournaments.refetch()}>
          Riprova
        </Button>
      </Layout>
    );
  }

  const { data, total, limit } = tournaments.data;
  const pages = pageCount(total, limit);

  return (
    <Layout filters={filters} onApply={applyFilters}>
      {data.length === 0 ? (
        <EmptyState
          filters={filters}
          page={page}
          pages={pages}
          onFirstPage={() => goToPage(FIRST_PAGE)}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {data.map((tournament) => (
              <li key={tournament.id}>
                <TournamentRow tournament={tournament} />
              </li>
            ))}
          </ul>

          <Pagination
            page={page}
            pageCount={pages}
            onPageChange={goToPage}
            label="Paginazione dei tornei"
          />
        </>
      )}
    </Layout>
  );
}

function Layout({
  filters,
  onApply,
  children
}: {
  filters: TournamentFilters;
  onApply: (filters: TournamentFilters) => void;
  children: ReactNode;
}) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Tornei</h1>
        <CreateTournamentLink />
      </div>

      {/* I due soli filtri che il contratto accetta. Applicazione immediata:
          un bottone «filtra» aggiungerebbe un passo a una scelta che si legge
          già come definitiva. */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Select
            label="Stato"
            name="status"
            value={filters.status ?? ANY}
            options={[
              { value: ANY, label: 'Tutti gli stati' },
              ...TOURNAMENT_STATUSES.map((status) => ({
                value: status,
                label: STATUS_LABELS[status]
              }))
            ]}
            onChange={(value) =>
              onApply({ ...filters, status: normalizeStatus(value) })
            }
          />
        </div>
        <div className="flex-1">
          <Select
            label="Gioco"
            name="game"
            value={filters.game ?? ANY}
            options={[
              { value: ANY, label: 'Tutti i giochi' },
              ...GAMES.map((game) => ({
                value: game,
                label: GAME_LABELS[game]
              }))
            ]}
            onChange={(value) =>
              onApply({ ...filters, game: normalizeGame(value) })
            }
          />
        </div>
      </div>

      {children}
    </section>
  );
}

/**
 * Come per i clan: il comando compare solo a chi ha una sessione. Chi crea un
 * torneo dev'essere Creator o Admin, ma quello lo decide il backend con un
 * `403` — qui si sa soltanto se c'è qualcuno, e portare al login chi stava
 * guardando una vetrina sarebbe un vicolo cieco travestito da invito.
 */
function CreateTournamentLink() {
  const sessionState = useSessionState();
  if (sessionState !== 'authenticated') return null;

  return (
    <Link
      to="/tournaments/new"
      className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 font-medium text-brand-contrast"
    >
      Crea un torneo
    </Link>
  );
}

function TournamentRow({ tournament }: { tournament: Tournament }) {
  return (
    <Link
      to="/tournaments/$tournamentId"
      params={{ tournamentId: tournament.id }}
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3"
    >
      <span className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{tournament.name}</span>
        {/* Lo stato a parole. «registration» è un valore dell'API, non una
            cosa che si legge. */}
        <span className="text-sm text-muted">
          {STATUS_LABELS[tournament.status]}
        </span>
      </span>

      <span className="flex flex-wrap items-center gap-2">
        <Badge>{GAME_LABELS[tournament.game]}</Badge>
        {tournament.allowedPlatforms.map((platform) => (
          <Badge key={platform} tone="brand">
            {platform}
          </Badge>
        ))}
      </span>

      <span className="flex flex-wrap gap-x-4 text-sm text-muted">
        <span>Iscrizione: {ticketPriceLabel(tournament.ticketPrice)}</span>
        <span>Montepremi: {tournament.prizePool} token</span>
      </span>
    </Link>
  );
}

/**
 * Tre vuoti diversi, che non vanno detti allo stesso modo: non esiste ancora
 * nessun torneo, il filtro non ha trovato niente, oppure si è finiti oltre
 * l'ultima pagina scrivendo l'indirizzo a mano.
 */
function EmptyState({
  filters,
  page,
  pages,
  onFirstPage
}: {
  filters: TournamentFilters;
  page: number;
  pages: number;
  onFirstPage: () => void;
}) {
  if (page > pages) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface px-4 py-8">
        <p className="text-muted">
          {`Questa pagina non esiste: l’elenco finisce alla pagina ${pages}.`}
        </p>
        <Button tone="ghost" onClick={onFirstPage}>
          Torna alla prima pagina
        </Button>
      </div>
    );
  }

  const hasFilters = filters.status !== undefined || filters.game !== undefined;

  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-8">
      <p className="text-muted">
        {hasFilters
          ? `Nessun torneo ${describeFilters(filters)} al momento.`
          : 'Nessun torneo ancora. Il primo che verrà creato comparirà qui.'}
      </p>
    </div>
  );
}

/** «Valorant», «con iscrizioni aperte», o entrambi: una frase sola. */
function describeFilters(filters: TournamentFilters): string {
  const parts: string[] = [];
  if (filters.game !== undefined) parts.push(GAME_LABELS[filters.game]);
  if (filters.status !== undefined)
    parts.push(`in stato «${STATUS_LABELS[filters.status]}»`);
  return parts.join(' ');
}
