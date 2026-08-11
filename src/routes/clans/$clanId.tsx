import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { Pagination } from '@/components/Pagination';
import { Select } from '@/components/Select';
import { useCurrentUserId } from '@/features/auth/queries';
import { useCreateSquad } from '@/features/clans/mutations';
import {
  FIRST_PAGE,
  GAME_LABELS,
  GAMES,
  PLATFORM_LABELS,
  PLATFORMS,
  pageCount,
  useClan,
  useClanSquads
} from '@/features/clans/queries';
import type { Game, Platform, SquadSummary } from '@/features/clans/queries';
import { ApiError, fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';

/** Le opzioni delle tendine, costruite una volta sola dalle enum del contratto. */
const GAME_OPTIONS = GAMES.map((game) => ({
  value: game,
  label: GAME_LABELS[game]
}));

const PLATFORM_OPTIONS = PLATFORMS.map((platform) => ({
  value: platform,
  label: PLATFORM_LABELS[platform]
}));

/**
 * Dettaglio di un clan, **pubblico** (`GET /clans/{clanId}` ha `security: []`).
 *
 * Elenca le sue squad, cosa che fino alla rigenerazione dell'11/08 il contratto
 * non permetteva: ora c'è `GET /clans/{clanId}/squads`, paginata e pubblica,
 * che dà `SquadSummary` — nome, gioco, piattaforma e **quante** persone, mai
 * quali. Il link al dettaglio di una squad porta invece dietro il gate: chi non
 * ha una sessione atterra al login e ci torna dopo, che è il comportamento
 * normale di `_auth` e qui è quello giusto.
 */
export const Route = createFileRoute('/clans/$clanId')({
  component: ClanDetailPage
});

/**
 * Un id malformato è un `400`, uno che non esiste un `404`: il backend li
 * distingue di proposito, e la pagina non deve appiattirli su un messaggio solo
 * — «non trovato» e «indirizzo sbagliato» si risolvono in modi diversi.
 */
const NOT_FOUND = 404;
const BAD_REQUEST = 400;

function ClanDetailPage() {
  const { clanId } = Route.useParams();
  const clan = useClan(clanId);

  if (clan.isPending) {
    return (
      <Layout title="Clan">
        <p className="text-muted">Caricamento del clan…</p>
      </Layout>
    );
  }

  if (clan.isError) {
    const status =
      clan.error instanceof ApiError ? clan.error.statusCode : undefined;

    return (
      <Layout title="Clan">
        <FormAlert>{errorMessageFor(status, clan.error)}</FormAlert>

        {/* Riprovare ha senso solo se non è stato il backend a dire di no:
            un 404 non cambia esito perché lo si richiede una seconda volta. */}
        {status === undefined && (
          <Button tone="ghost" onClick={() => void clan.refetch()}>
            Riprova
          </Button>
        )}

        <BackToList />
      </Layout>
    );
  }

  return (
    <Layout title={clan.data.name}>
      <dl className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
        <Row label="Nome" value={clan.data.name} />
        {clan.data.tag !== undefined && (
          <Row label="Sigla" value={clan.data.tag} />
        )}
        {/* `ownerId` è un id di profilo: il contratto non offre modo di
            risolverlo in un nome — `/profile` è il profilo di chi ha il token,
            e non esiste una lettura per id. Si mostra ciò che si ha. */}
        <Row label="Proprietario" value={clan.data.ownerId} />
      </dl>

      <ClanSquads clanId={clanId} />

      <NewSquadSection clanId={clanId} ownerId={clan.data.ownerId} />

      <BackToList />
    </Layout>
  );
}

/**
 * Creare una squad, ma solo per il proprietario del clan.
 *
 * Il permesso si deriva da un **fatto del dato** — `profile.id === ownerId` —
 * non da un ruolo dedotto altrove: è la stessa regola che il backend applicherà
 * (`403` a chiunque altro), letta dall'unica fonte che il client ha in mano.
 * Da anonimo `useCurrentUserId()` è `undefined` e la sezione non esiste: non un
 * form disabilitato, non un invito ad accedere — proprio niente.
 *
 * Il form sta **qui**, non su una rotta figlia protetta: la squad nasce dentro
 * un clan, e vederla comparire nell'elenco sopra è la conferma che è successo.
 */
function NewSquadSection({
  clanId,
  ownerId
}: {
  clanId: string;
  ownerId: string;
}) {
  const currentUserId = useCurrentUserId();
  if (currentUserId !== ownerId) return null;

  return <NewSquadForm clanId={clanId} />;
}

function NewSquadForm({ clanId }: { clanId: string }) {
  const navigate = useNavigate();
  const create = useCreateSquad(clanId);

  // `noUncheckedIndexedAccess` è attivo: il primo elemento di un array è
  // `T | undefined` per il compilatore, anche quando le enum del contratto
  // garantiscono che ci sia. Il default si dichiara, non si indicizza.
  const [name, setName] = useState('');
  const [game, setGame] = useState<Game>('valorant');
  const [platform, setPlatform] = useState<Platform>('PC');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    create.mutate(
      { name: name.trim(), game, platform },
      {
        onSuccess: (squad) => {
          void navigate({
            to: '/squads/$squadId',
            params: { squadId: squad.id }
          });
        }
      }
    );
  }

  const headline =
    create.error !== null && !hasSquadFieldDetail(create.error)
      ? formErrorMessage(create.error)
      : undefined;

  return (
    <Section title="Crea una squad">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {/* L'errore sta qui, accanto all'azione che lo ha prodotto, non in
            cima alla pagina: il 409 di cooldown sulla fondazione parla di
            questo form, e in testa sembrerebbe riferito al clan. */}
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Nome della squad"
          name="squad-name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrorFrom(create.error, '/name')}
          hint="Da 2 a 40 caratteri."
        />

        <Select
          label="Gioco"
          name="squad-game"
          value={game}
          options={GAME_OPTIONS}
          onChange={setGame}
          error={fieldErrorFrom(create.error, '/game')}
        />

        {/* Obbligatoria, e strutturale: decide l'eligibilità ai tornei
            (`ADR-006` D5). Una squad è di una piattaforma sola. */}
        <Select
          label="Piattaforma"
          name="squad-platform"
          value={platform}
          options={PLATFORM_OPTIONS}
          onChange={setPlatform}
          error={fieldErrorFrom(create.error, '/platform')}
        />

        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creazione…' : 'Crea la squad'}
        </Button>
      </form>
    </Section>
  );
}

function hasSquadFieldDetail(error: unknown): boolean {
  return ['/name', '/game', '/platform'].some(
    (path) => fieldErrorFrom(error, path) !== undefined
  );
}

/**
 * Le squad del clan.
 *
 * La pagina di questa sezione sta in uno **stato locale**, non nell'URL, ed è
 * l'unico posto del progetto dove ci si discosta dalla regola dell'elenco dei
 * clan: lì l'indirizzo *è* la lista, qui identifica il clan. Aggiungere un
 * `?squads=2` obbligherebbe ogni link al dettaglio a portarselo dietro, per
 * rendere linkabile lo scorrimento di una sottosezione che nessuno condivide.
 *
 * Un errore qui **non** cancella il clan che sta sopra: si degrada la sezione,
 * non la pagina.
 */
function ClanSquads({ clanId }: { clanId: string }) {
  const [page, setPage] = useState(FIRST_PAGE);
  const squads = useClanSquads(clanId, page);

  if (squads.isPending) {
    return (
      <Section title="Squad">
        <p className="text-sm text-muted">Caricamento delle squad…</p>
      </Section>
    );
  }

  if (squads.isError) {
    return (
      <Section title="Squad">
        <FormAlert>{formErrorMessage(squads.error)}</FormAlert>
        <Button tone="ghost" onClick={() => void squads.refetch()}>
          Riprova
        </Button>
      </Section>
    );
  }

  const { data, total, limit } = squads.data;

  if (data.length === 0) {
    return (
      <Section title="Squad">
        <p className="text-sm text-muted">Nessuna squad ancora.</p>
      </Section>
    );
  }

  const pages = pageCount(total, limit);

  return (
    <Section title="Squad">
      <ul className="flex flex-col gap-2">
        {data.map((squad) => (
          <li key={squad.id}>
            <SquadRow squad={squad} />
          </li>
        ))}
      </ul>

      {/* La paginazione compare solo se c'è più di una pagina: un controllo
          interamente disabilitato sotto una lista di tre squad è arredamento. */}
      {pages > FIRST_PAGE && (
        <Pagination
          page={page}
          pageCount={pages}
          onPageChange={setPage}
          label="Paginazione delle squad del clan"
        />
      )}
    </Section>
  );
}

/**
 * Una squad in vetrina. `SquadSummary` dà quante persone, non quali: il link
 * porta al dettaglio, che è dietro il gate perché lì ci sono le persone.
 */
function SquadRow({ squad }: { squad: SquadSummary }) {
  return (
    <Link
      to="/squads/$squadId"
      params={{ squadId: squad.id }}
      className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
    >
      <span className="font-medium">{squad.name}</span>
      <span className="flex flex-wrap items-center gap-2">
        <Badge>{squad.game}</Badge>
        <Badge tone="brand">{squad.platform}</Badge>
        <span className="text-sm text-muted">
          {memberCountLabel(squad.membersCount)}
        </span>
      </span>
    </Link>
  );
}

/** «1 membro», non «1 membri»: il plurale sbagliato si nota, ed è gratis. */
function memberCountLabel(count: number): string {
  return count === 1 ? '1 membro' : `${count} membri`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function errorMessageFor(status: number | undefined, error: unknown): string {
  if (status === NOT_FOUND) return 'Questo clan non esiste, o è stato sciolto.';
  if (status === BAD_REQUEST) return 'L’indirizzo di questo clan non è valido.';
  return formErrorMessage(error);
}

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}

/**
 * `search` è obbligatorio perché l'elenco dichiara `page` nella sua rotta: si
 * torna alla **prima** pagina, non a quella da cui si era partiti. Il router
 * non la ricorda, e inventare qui un ritorno «alla pagina giusta» vorrebbe dire
 * portarsi dietro uno stato che nessuno ha chiesto.
 */
function BackToList() {
  return (
    <Link
      to="/clans"
      search={{ page: FIRST_PAGE }}
      className="text-sm text-brand underline"
    >
      Torna all&apos;elenco dei clan
    </Link>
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
