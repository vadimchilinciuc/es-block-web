import { Link, createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { GAME_LABELS } from '@/features/clans/queries';
import { Bracket } from '@/features/tournaments/Bracket';
import {
  PRIZE_SCHEME_LABELS,
  STATUS_LABELS,
  squadLabel,
  ticketPriceLabel,
  useTournament
} from '@/features/tournaments/queries';
import type { Tournament } from '@/features/tournaments/queries';
import { ApiError, formErrorMessage } from '@/lib/api/errors';
import { FIRST_PAGE } from '@/lib/pagination';

/**
 * Dettaglio di un torneo — **pubblico**, ed è il fulcro del go-to-market: il
 * link che si condivide deve aprirsi senza login e dire subito a che punto
 * siamo (`ADR-001`).
 *
 * **Nessuna azione**: iscriversi, avviare, registrare un risultato sono FE-M3b.
 * Nemmeno lo storico eventi, che è l'unica rotta `tournaments` autenticata e
 * che qui non avrebbe modo di caricarsi.
 */
export const Route = createFileRoute('/tournaments/$tournamentId')({
  component: TournamentDetailPage
});

const NOT_FOUND = 404;
const BAD_REQUEST = 400;

function TournamentDetailPage() {
  const { tournamentId } = Route.useParams();
  const tournament = useTournament(tournamentId);

  if (tournament.isPending) {
    return (
      <Layout title="Torneo">
        <p className="text-muted">Caricamento del torneo…</p>
      </Layout>
    );
  }

  if (tournament.isError) {
    const status =
      tournament.error instanceof ApiError
        ? tournament.error.statusCode
        : undefined;

    return (
      <Layout title="Torneo">
        <FormAlert>{errorMessageFor(status, tournament.error)}</FormAlert>

        {/* Su un 404 non si offre di riprovare: non cambia esito. */}
        {status === undefined && (
          <Button tone="ghost" onClick={() => void tournament.refetch()}>
            Riprova
          </Button>
        )}

        <BackToList />
      </Layout>
    );
  }

  return <TournamentDetail tournament={tournament.data} />;
}

function TournamentDetail({ tournament }: { tournament: Tournament }) {
  const iscritti = tournament.participants.length;

  return (
    <Layout title={tournament.name}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{GAME_LABELS[tournament.game]}</Badge>
        {tournament.allowedPlatforms.map((platform) => (
          <Badge key={platform} tone="brand">
            {platform}
          </Badge>
        ))}
        <span className="text-sm text-muted">
          {STATUS_LABELS[tournament.status]}
        </span>
      </div>

      <dl className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
        <Row
          label="Iscrizione"
          value={ticketPriceLabel(tournament.ticketPrice)}
        />
        <Row label="Montepremi" value={`${tournament.prizePool} token`} />
        {/* Lo schema a parole: `split_70_30` non dice niente a chi legge. */}
        <Row
          label="Premi"
          value={PRIZE_SCHEME_LABELS[tournament.prizeScheme]}
        />
      </dl>

      <Section
        title={`Squad iscritte (${iscritti}/${tournament.maxParticipants})`}
      >
        {iscritti === 0 ? (
          <p className="text-sm text-muted">Nessuna squad iscritta per ora.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {tournament.participants.map((participant) => (
              <li
                key={participant.squadId}
                // L'id intero nel `title`: la forma corta serve a stare nella
                // riga, non a nascondere il dato.
                title={participant.squadId}
                className="flex min-h-11 items-center rounded-md border border-border bg-surface px-3 py-2 text-sm"
              >
                {squadLabel(participant.squadId)}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Tabellone">
        {tournament.bracket.length === 0 ? (
          <p className="text-sm text-muted">
            Il tabellone apparirà all&apos;avvio del torneo.
          </p>
        ) : (
          <Bracket nodes={tournament.bracket} />
        )}
      </Section>

      <BackToList />
    </Layout>
  );
}

function errorMessageFor(status: number | undefined, error: unknown): string {
  if (status === NOT_FOUND) return 'Questo torneo non esiste.';
  if (status === BAD_REQUEST)
    return 'L’indirizzo di questo torneo non è valido.';
  return formErrorMessage(error);
}

function BackToList() {
  return (
    <Link
      to="/tournaments"
      search={{ page: FIRST_PAGE }}
      className="text-sm text-brand underline"
    >
      Torna all&apos;elenco dei tornei
    </Link>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
