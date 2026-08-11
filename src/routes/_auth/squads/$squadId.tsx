import { Link, createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { displayName, useSquad } from '@/features/clans/queries';
import type { Squad, SquadPending } from '@/features/clans/queries';
import { ApiError, formErrorMessage } from '@/lib/api/errors';

/**
 * Dettaglio di una squad, in **sola lettura**.
 *
 * Protetta per collocazione, e qui è anche giusto che lo sia: `members` e
 * `pending` sono dati di persone, non materiale da link condiviso.
 *
 * Le azioni — invitare, chiedere di entrare, rispondere, uscire — sono FE-M2b.
 * Non ci sono bottoni disabilitati ad aspettarle: un controllo che non fa nulla
 * è una promessa che la pagina non può mantenere.
 */
export const Route = createFileRoute('/_auth/squads/$squadId')({
  component: SquadDetailPage
});

const NOT_FOUND = 404;
const BAD_REQUEST = 400;

function SquadDetailPage() {
  const { squadId } = Route.useParams();
  const squad = useSquad(squadId);

  if (squad.isPending) {
    return (
      <Layout title="Squad">
        <p className="text-muted">Caricamento della squad…</p>
      </Layout>
    );
  }

  if (squad.isError) {
    const status =
      squad.error instanceof ApiError ? squad.error.statusCode : undefined;

    return (
      <Layout title="Squad">
        <FormAlert>{errorMessageFor(status, squad.error)}</FormAlert>
        {status === undefined && (
          <Button tone="ghost" onClick={() => void squad.refetch()}>
            Riprova
          </Button>
        )}
      </Layout>
    );
  }

  return <SquadDetail squad={squad.data} />;
}

function SquadDetail({ squad }: { squad: Squad }) {
  // Due liste separate, nominate. Un invito parte dalla squad verso una
  // persona, una richiesta dalla persona verso la squad: hanno mittenti
  // opposti e si rispondono in modi diversi. Una lista sola che li impagina
  // insieme costringerebbe a leggere il tipo riga per riga per capire chi ha
  // chiesto cosa a chi.
  const invites = squad.pending.filter((entry) => entry.type === 'invite');
  const requests = squad.pending.filter((entry) => entry.type === 'request');

  return (
    <Layout title={squad.name}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{squad.game}</Badge>
        {/* La piattaforma è una sola, ed è strutturale: decide l'eligibilità
            ai tornei (`ADR-006` D5). Sta accanto al gioco, non in fondo. */}
        <Badge tone="brand">{squad.platform}</Badge>
        {!squad.active && <Badge>Sciolta</Badge>}
      </div>

      {!squad.active && (
        <FormAlert>
          Questa squad è stata sciolta: resta consultabile, ma non partecipa più
          ai tornei.
        </FormAlert>
      )}

      <p className="text-sm text-muted">
        Clan:{' '}
        <Link
          to="/clans/$clanId"
          params={{ clanId: squad.clanId }}
          className="text-brand underline"
        >
          {squad.clanId}
        </Link>
      </p>

      <Section title="Formazione">
        {/* `members` include sempre il leader (`ADR-005` D1): non si aggiunge
            a mano, si marca quello che c'è già — incrociando `leaderId` con gli
            `userId`. Il nome del leader vive qui dentro: il contratto non lo
            duplica accanto all'id, e ha ragione. */}
        <ul className="flex flex-col gap-2">
          {squad.members.map((member) => (
            <li
              key={member.userId}
              className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2 text-sm"
            >
              <span>{displayName(member)}</span>
              {member.userId === squad.leaderId && (
                <Badge tone="brand">Leader</Badge>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Inviti">
        <PendingList
          entries={invites}
          empty="Nessun invito in attesa di risposta."
        />
      </Section>

      <Section title="Richieste">
        <PendingList
          entries={requests}
          empty="Nessuna richiesta di ingresso in attesa."
        />
      </Section>

      <p className="text-sm text-muted">
        Le azioni su questa squad — invitare, chiedere di entrare, rispondere,
        uscire — arrivano con FE-M2b.
      </p>
    </Layout>
  );
}

function PendingList({
  entries,
  empty
}: {
  entries: readonly SquadPending[];
  empty: string;
}) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted">{empty}</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {entries.map((entry) => (
        <li
          key={`${entry.type}-${entry.userId}`}
          className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm"
        >
          {/* Stesso ripiego della formazione: `username` può mancare, e allora
              si mostra l'`userId` invece di una riga vuota. */}
          <span>{displayName(entry)}</span>
          <span className="text-muted">{formatDate(entry.at)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * La data com'è arrivata se non è leggibile: una stringa che non si sa
 * interpretare si mostra grezza, non si nasconde. `new Date('…')` non lancia
 * su un valore storto — produce un `Invalid Date` — quindi il controllo è
 * esplicito.
 */
function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('it-IT');
}

function errorMessageFor(status: number | undefined, error: unknown): string {
  if (status === NOT_FOUND) return 'Questa squad non esiste.';
  if (status === BAD_REQUEST)
    return 'L’indirizzo di questa squad non è valido.';
  return formErrorMessage(error);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}
