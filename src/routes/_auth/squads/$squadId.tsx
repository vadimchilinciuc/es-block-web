import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { ConfirmAction } from '@/components/ConfirmAction';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { Select } from '@/components/Select';
import { membershipErrorMessage } from '@/features/clans/errors';
import {
  useInviteToSquad,
  useKickFromSquad,
  useLeaveSquad,
  useRequestToJoin,
  useRespondToPending,
  useTransferLeadership
} from '@/features/clans/mutations';
import { displayName, useSquad } from '@/features/clans/queries';
import type {
  Squad,
  SquadMember,
  SquadPending
} from '@/features/clans/queries';
import { useProfile } from '@/features/profile/queries';
import {
  ApiError,
  cooldownUntilFrom,
  fieldErrorFrom,
  formErrorMessage
} from '@/lib/api/errors';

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

  // Chi sono io rispetto a questa squad, dedotto **dai fatti del dato** e da
  // nient'altro: nessun ruolo calcolato altrove, nessuna regola replicata.
  const profile = useProfile();
  const me = profile.data?.id;
  const isLeader = me !== undefined && me === squad.leaderId;
  const isMember =
    me !== undefined && squad.members.some((member) => member.userId === me);
  const myInvite = squad.pending.find(
    (entry) => entry.type === 'invite' && entry.userId === me
  );
  const myRequest = squad.pending.find(
    (entry) => entry.type === 'request' && entry.userId === me
  );

  // Una conferma aperta alla volta: aprire la seconda chiude la prima, così
  // non restano in giro domande a metà su azioni che non si annullano.
  const [confirming, setConfirming] = useState<string | null>(null);

  // Una squad sciolta non si modifica più: il backend rifiuterebbe tutto, e
  // qui non è una regola indovinata — è `active`, un fatto che il dato porta.
  const actionsAvailable = squad.active && me !== undefined;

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
              className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2 text-sm"
            >
              <span>{displayName(member)}</span>
              <span className="flex flex-wrap items-center gap-2">
                {member.userId === squad.leaderId && (
                  <Badge tone="brand">Leader</Badge>
                )}
                {/* Il leader non espelle sé stesso: per lasciare la squad c'è
                    l'uscita, che è un'altra azione con altre conseguenze. */}
                {actionsAvailable &&
                  isLeader &&
                  member.userId !== squad.leaderId && (
                    <KickAction
                      squadId={squad.id}
                      member={member}
                      confirming={confirming}
                      setConfirming={setConfirming}
                    />
                  )}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Inviti">
        <PendingList
          entries={invites}
          empty="Nessun invito in attesa di risposta."
          squadId={squad.id}
          // Un invito lo accetta **l'invitato**, non il leader: le uniche voci
          // con dei comandi sono quelle che riguardano chi sta guardando.
          respondableUserId={actionsAvailable && myInvite ? me : undefined}
        />
      </Section>

      <Section title="Richieste">
        <PendingList
          entries={requests}
          empty="Nessuna richiesta di ingresso in attesa."
          squadId={squad.id}
          // Una richiesta la risponde il leader, e per tutte: `respondAll` dice
          // che i comandi vanno su ogni riga, non su una sola.
          respondAll={actionsAvailable && isLeader}
        />
      </Section>

      {actionsAvailable && isLeader && <InviteSection squadId={squad.id} />}

      {actionsAvailable && isLeader && squad.members.length > 1 && (
        <TransferSection
          squad={squad}
          confirming={confirming}
          setConfirming={setConfirming}
        />
      )}

      {actionsAvailable && isMember && (
        <LeaveSection
          squadId={squad.id}
          isLeader={isLeader}
          confirming={confirming}
          setConfirming={setConfirming}
        />
      )}

      {actionsAvailable && !isMember && myInvite === undefined && (
        <RequestSection
          squadId={squad.id}
          alreadyRequested={myRequest !== undefined}
        />
      )}

      {!squad.active && (
        <p className="text-sm text-muted">
          Su una squad sciolta non c&apos;è nessuna azione: non si entra, non si
          esce, non si invita.
        </p>
      )}
    </Layout>
  );
}

/** L'espulsione di un membro, decisa dal leader. Vale come un'uscita. */
function KickAction({
  squadId,
  member,
  confirming,
  setConfirming
}: {
  squadId: string;
  member: SquadMember;
  confirming: string | null;
  setConfirming: (key: string | null) => void;
}) {
  const kick = useKickFromSquad(squadId);
  const key = `kick:${member.userId}`;
  const name = displayName(member);

  return (
    <span className="flex flex-col items-end gap-2">
      {kick.error !== null && (
        <FormAlert>{membershipErrorMessage(kick.error)}</FormAlert>
      )}
      <ConfirmAction
        label="Espelli"
        question={`Espellere ${name}? Per quattordici giorni non potrà rientrare in una squad di questo gioco.`}
        confirmLabel="Sì, espelli"
        pending={kick.isPending}
        pendingLabel="Espulsione…"
        open={confirming === key}
        onOpen={() => setConfirming(key)}
        onCancel={() => setConfirming(null)}
        onConfirm={() =>
          kick.mutate(
            { playerId: member.userId },
            { onSuccess: () => setConfirming(null) }
          )
        }
      />
    </span>
  );
}

/**
 * L'invito, per **id di profilo incollato**.
 *
 * Il contratto vuole un `playerId` di 24 caratteri esadecimali e non offre
 * nessuna ricerca utenti: non c'è modo, oggi, di trovare una persona per nome.
 * Il campo lo dice apertamente invece di far indovinare cosa incollarci — una
 * casella che chiede un id senza spiegare dove si prende è un vicolo cieco.
 * La lacuna è registrata nel tracker come dipendenza verso il backend.
 */
function InviteSection({ squadId }: { squadId: string }) {
  const invite = useInviteToSquad(squadId);
  const [playerId, setPlayerId] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    invite.mutate(
      { playerId: playerId.trim() },
      { onSuccess: () => setPlayerId('') }
    );
  }

  // Il `409` di cooldown **nomina un campo** (`path: '/playerId'`), verificato
  // contro il backend reale: lasciato al suo corso finirebbe sotto la casella,
  // con le parole generiche del detail, e la data di sblocco — che è l'unica
  // informazione utile lì dentro — non si vedrebbe da nessuna parte. Quando
  // c'è una data, quella vince, e va in testa alla sezione.
  const isCooldown = cooldownUntilFrom(invite.error) !== null;
  const fieldError = isCooldown
    ? undefined
    : fieldErrorFrom(invite.error, '/playerId');

  const headline =
    invite.error !== null && fieldError === undefined
      ? membershipErrorMessage(invite.error)
      : undefined;

  return (
    <Section title="Invita un giocatore">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Identificativo del giocatore"
          name="playerId"
          required
          value={playerId}
          onChange={(event) => setPlayerId(event.target.value)}
          error={fieldError}
          hint="Il codice di 24 caratteri che compare nella formazione di una squad, accanto a chi non ha ancora un nome utente. Una ricerca per nome non c’è ancora."
        />

        <Button type="submit" disabled={invite.isPending}>
          {invite.isPending ? 'Invio…' : 'Invita'}
        </Button>
      </form>
    </Section>
  );
}

/** Il passaggio di consegne, con il nuovo leader scelto fra i membri. */
function TransferSection({
  squad,
  confirming,
  setConfirming
}: {
  squad: Squad;
  confirming: string | null;
  setConfirming: (key: string | null) => void;
}) {
  const transfer = useTransferLeadership(squad.id);

  const candidates = squad.members.filter(
    (member) => member.userId !== squad.leaderId
  );
  const [newLeaderId, setNewLeaderId] = useState(
    () => candidates[0]?.userId ?? ''
  );

  const chosen = candidates.find((member) => member.userId === newLeaderId);
  const chosenName = chosen === undefined ? newLeaderId : displayName(chosen);

  return (
    <Section title="Passa la leadership">
      {transfer.error !== null && (
        <FormAlert>{membershipErrorMessage(transfer.error)}</FormAlert>
      )}

      <Select
        label="Nuovo leader"
        name="newLeaderId"
        value={newLeaderId}
        options={candidates.map((member) => ({
          value: member.userId,
          label: displayName(member)
        }))}
        onChange={setNewLeaderId}
        disabled={confirming === TRANSFER_KEY}
      />

      <ConfirmAction
        label="Passa la leadership"
        question={`Passare la leadership a ${chosenName}? Da quel momento le decisioni sulla squad saranno sue, e per riaverla dovrà restituirtela.`}
        confirmLabel="Sì, passa la leadership"
        pending={transfer.isPending}
        pendingLabel="Passaggio…"
        open={confirming === TRANSFER_KEY}
        onOpen={() => setConfirming(TRANSFER_KEY)}
        onCancel={() => setConfirming(null)}
        onConfirm={() =>
          transfer.mutate(
            { newLeaderId },
            { onSuccess: () => setConfirming(null) }
          )
        }
      />
    </Section>
  );
}

const TRANSFER_KEY = 'transfer';
const LEAVE_KEY = 'leave';

/**
 * L'uscita dalla squad, offerta a **ogni** membro, leader compreso.
 *
 * Che un leader debba prima trasferire la leadership è una regola del backend,
 * e le regole non si replicano qui (principio di FE-M2): nascondere il comando
 * al leader lo lascerebbe senza una strada e senza una spiegazione — e non
 * sarebbe nemmeno corretto, perché il leader **ultimo membro** può uscire, e
 * uscendo scioglie la squad. Se la regola morde, il `409` del backend lo dice
 * qui accanto, con le sue parole.
 */
function LeaveSection({
  squadId,
  isLeader,
  confirming,
  setConfirming
}: {
  squadId: string;
  isLeader: boolean;
  confirming: string | null;
  setConfirming: (key: string | null) => void;
}) {
  const leave = useLeaveSquad(squadId);

  return (
    <Section title="Lascia la squad">
      <p className="text-sm text-muted">
        Uscire fa scattare un blocco di quattordici giorni: per quel periodo non
        potrai entrare in un&apos;altra squad di questo gioco.
        {isLeader &&
          ' Da leader, potresti dover prima passare la leadership a un altro membro.'}
      </p>

      {leave.error !== null && (
        <FormAlert>{membershipErrorMessage(leave.error)}</FormAlert>
      )}

      <ConfirmAction
        label="Lascia la squad"
        question="Confermi di voler lasciare la squad?"
        confirmLabel="Sì, esci"
        pending={leave.isPending}
        pendingLabel="Uscita…"
        open={confirming === LEAVE_KEY}
        onOpen={() => setConfirming(LEAVE_KEY)}
        onCancel={() => setConfirming(null)}
        onConfirm={() =>
          leave.mutate(undefined, { onSuccess: () => setConfirming(null) })
        }
      />
    </Section>
  );
}

/**
 * La richiesta di ingresso, per chi è fuori.
 *
 * Il comando c'è **sempre**, anche per chi è in cooldown: il client non sa se
 * lo è — è una regola del backend, e l'unico modo di saperlo è chiedere. Un
 * bottone assente non spiega niente; un `409` con la data di sblocco sì.
 */
function RequestSection({
  squadId,
  alreadyRequested
}: {
  squadId: string;
  alreadyRequested: boolean;
}) {
  const request = useRequestToJoin(squadId);

  return (
    <Section title="Entra nella squad">
      {alreadyRequested && (
        <p className="text-sm text-muted">
          La tua richiesta è già in attesa: tocca al leader rispondere.
        </p>
      )}

      {request.error !== null && (
        <FormAlert>{membershipErrorMessage(request.error)}</FormAlert>
      )}

      <Button
        onClick={() => request.mutate()}
        disabled={request.isPending}
        tone="primary"
      >
        {request.isPending ? 'Invio…' : 'Chiedi di entrare'}
      </Button>
    </Section>
  );
}

/**
 * Le voci in sospeso, con i comandi di risposta dove spettano.
 *
 * Chi può rispondere a cosa lo dice il contratto: un invito lo accetta
 * l'invitato (`respondableUserId`, una riga sola — la propria), una richiesta
 * il leader (`respondAll`, tutte le righe). Non è una regola dedotta: è la
 * stessa distinzione che il backend usa per decidere chi autorizzare.
 */
function PendingList({
  entries,
  empty,
  squadId,
  respondableUserId,
  respondAll = false
}: {
  entries: readonly SquadPending[];
  empty: string;
  squadId: string;
  respondableUserId?: string | undefined;
  respondAll?: boolean;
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
          <span className="flex flex-wrap items-center gap-3">
            <span className="text-muted">{formatDate(entry.at)}</span>
            {(respondAll || respondableUserId === entry.userId) && (
              <RespondActions squadId={squadId} entry={entry} />
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Accetta o rifiuta, senza conferma: nessuna delle due è irreversibile — un
 * invito rifiutato si può rifare, una richiesta respinta si può ripresentare —
 * e una domanda in più su un gesto che si ripete è solo un ostacolo.
 *
 * `playerId` viaggia sempre: al leader serve per dire **quale** richiesta, e
 * all'invitato non fa danno, perché è comunque il suo.
 */
function RespondActions({
  squadId,
  entry
}: {
  squadId: string;
  entry: SquadPending;
}) {
  const respond = useRespondToPending(squadId);

  return (
    <span className="flex flex-col items-end gap-2">
      {respond.error !== null && (
        <FormAlert>{membershipErrorMessage(respond.error)}</FormAlert>
      )}
      <span className="flex gap-2">
        <Button
          onClick={() =>
            respond.mutate({ accept: true, playerId: entry.userId })
          }
          disabled={respond.isPending}
        >
          Accetta
        </Button>
        <Button
          tone="ghost"
          onClick={() =>
            respond.mutate({ accept: false, playerId: entry.userId })
          }
          disabled={respond.isPending}
        >
          Rifiuta
        </Button>
      </span>
    </span>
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
