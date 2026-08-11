import { Link, createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { useCurrentUserId } from '@/features/auth/queries';
import { GAME_LABELS } from '@/features/clans/queries';
import { Bracket } from '@/features/tournaments/Bracket';
import {
  CreatorActions,
  ParticipationActions
} from '@/features/tournaments/actions';
import { EventLog } from '@/features/tournaments/EventLog';
import { MatchActions } from '@/features/tournaments/MatchActions';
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

  // Chi sto guardando, e cosa mi autorizzano **i fatti del dato**. Su una
  // pagina pubblica la sessione va chiesta esplicitamente: `useCurrentUserId`
  // se ne occupa (il buco chiuso in FE-M2b), e da anonimo resta `undefined`,
  // che qui significa «nessun comando».
  const me = useCurrentUserId();
  const isCreator = me !== undefined && me === tournament.creatorId;
  const isReferee = me !== undefined && tournament.refereeIds.includes(me);

  /**
   * Chi inserisce i risultati: gli **arbitri** se ce n'è almeno uno, altrimenti
   * il **creatore** (`ADR-006` D8). Non è una regola indovinata — è
   * `refereeIds`, un campo che la risposta porta: dal primo arbitro assegnato
   * il creatore riceve `403` anche sui propri tornei, e continuare a mostrargli
   * i comandi sarebbe una promessa falsa.
   */
  const canRecordResults =
    tournament.status === 'in_progress' &&
    (tournament.refereeIds.length === 0 ? isCreator : isReferee);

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
        <Row label="Montepremi" value={prizePoolLabel(tournament)} />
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

      {/* Le azioni sui match stanno **sotto** il tabellone, non dentro:
          `Bracket` resta puro, e comandi infilati in colonne che già scorrono
          in orizzontale sarebbero illeggibili su un telefono. */}
      {canRecordResults && <MatchActions tournament={tournament} />}

      {isCreator && <CreatorActions tournament={tournament} />}

      {/* Iscriversi ha senso solo mentre le iscrizioni sono aperte: fuori da
          quello stato il backend rifiuterebbe sempre, e un comando che non può
          riuscire è una promessa falsa. */}
      {me !== undefined && tournament.status === 'registration' && (
        <ParticipationActions tournament={tournament} />
      )}

      {/* Riservato a chi organizza e a chi arbitra: la deduzione è del client,
          e il `403` del backend resta gestito dentro il componente. */}
      {(isCreator || isReferee) && <EventLog tournamentId={tournament.id} />}

      <BackToList />
    </Layout>
  );
}

/**
 * Il montepremi, con un caso che i dati veri hanno smascherato.
 *
 * `prizePool` è la **proiezione dell'escrow** del torneo, non il premio in
 * palio: quando la finale si decide il backend paga i vincitori e l'escrow si
 * svuota, quindi su un torneo `completed` vale **`0`** — verificato su `:3001`,
 * dove un montepremi da 20 token è diventato `prizePool: 0` con un
 * `prize_payout` di 18 al vincitore e 2 di fee.
 *
 * Scrivere «Montepremi: 0 token» sotto un torneo concluso direbbe che non c'era
 * niente in palio, che è il contrario di quello che è successo. L'importo
 * distribuito non è leggibile da qui — sta nell'evento `completed`, che è
 * riservato — quindi non lo si inventa: si dice che è stato assegnato.
 */
function prizePoolLabel(tournament: Tournament): string {
  if (tournament.status === 'completed' && tournament.ticketPrice > 0) {
    return 'Assegnato ai vincitori';
  }
  return `${tournament.prizePool} token`;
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
