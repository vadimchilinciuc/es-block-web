import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { Select } from '@/components/Select';
import { GAME_LABELS, GAMES, PLATFORMS } from '@/features/clans/queries';
import type { Game, Platform } from '@/features/clans/queries';
import { useCreateTournament } from '@/features/tournaments/mutations';
import {
  PRIZE_SCHEME_LABELS,
  ticketPriceLabel
} from '@/features/tournaments/queries';
import type { PrizeScheme } from '@/features/tournaments/queries';
import { fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';
import { FIRST_PAGE } from '@/lib/pagination';

/**
 * Creazione di un torneo (Creator o Admin).
 *
 * Sta sotto `_auth/` mentre `/tournaments` è pubblica: la stessa convivenza già
 * verificata per `/clans/new` — `_auth` è pathless, e un segmento **statico**
 * batte uno parametrico, quindi `/tournaments/new` non finisce dentro
 * `/tournaments/$tournamentId`.
 *
 * Desktop-first nella disposizione — chi organizza un torneo lo fa da un
 * computer — ma senza niente che si rompa su un telefono: le due colonne
 * diventano una, e i controlli sono gli stessi.
 */
export const Route = createFileRoute('/_auth/tournaments/new')({
  component: NewTournamentPage
});

/** I limiti li dichiara il contratto: `name` 3–80, `maxParticipants` 2–256. */
const NAME_MIN = 3;
const NAME_MAX = 80;
const MIN_PARTICIPANTS = 2;
const MAX_PARTICIPANTS = 256;
const DEFAULT_PARTICIPANTS = 8;

const GAME_OPTIONS = GAMES.map((game) => ({
  value: game,
  label: GAME_LABELS[game]
}));

const PRIZE_SCHEMES = Object.keys(PRIZE_SCHEME_LABELS) as PrizeScheme[];
const PRIZE_OPTIONS = PRIZE_SCHEMES.map((scheme) => ({
  value: scheme,
  label: PRIZE_SCHEME_LABELS[scheme]
}));

const FIELD_PATHS = [
  '/name',
  '/game',
  '/allowedPlatforms',
  '/maxParticipants',
  '/ticketPrice',
  '/prizeScheme'
];

function NewTournamentPage() {
  const navigate = useNavigate();
  const create = useCreateTournament();

  const [name, setName] = useState('');
  const [game, setGame] = useState<Game>('valorant');
  const [platforms, setPlatforms] = useState<Platform[]>(['PC']);
  const [maxParticipants, setMaxParticipants] = useState(
    String(DEFAULT_PARTICIPANTS)
  );
  const [ticketPrice, setTicketPrice] = useState('0');
  const [prizeScheme, setPrizeScheme] =
    useState<PrizeScheme>('winner_takes_all');

  function togglePlatform(platform: Platform) {
    setPlatforms((previous) =>
      previous.includes(platform)
        ? previous.filter((value) => value !== platform)
        : [...previous, platform]
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    create.mutate(
      {
        name: name.trim(),
        game,
        allowedPlatforms: platforms,
        maxParticipants: Number(maxParticipants),
        ticketPrice: Number(ticketPrice),
        prizeScheme
      },
      {
        onSuccess: (tournament) => {
          void navigate({
            to: '/tournaments/$tournamentId',
            params: { tournamentId: tournament.id }
          });
        }
      }
    );
  }

  const headline =
    create.error !== null && !hasFieldDetail(create.error)
      ? formErrorMessage(create.error)
      : undefined;

  const price = Number(ticketPrice);

  return (
    <Layout>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Nome del torneo"
          name="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrorFrom(create.error, '/name')}
          hint={`Da ${NAME_MIN} a ${NAME_MAX} caratteri.`}
        />

        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label="Gioco"
            name="game"
            value={game}
            options={GAME_OPTIONS}
            onChange={setGame}
            error={fieldErrorFrom(create.error, '/game')}
          />

          <FormField
            label="Numero massimo di squad"
            name="maxParticipants"
            type="number"
            inputMode="numeric"
            min={MIN_PARTICIPANTS}
            max={MAX_PARTICIPANTS}
            required
            value={maxParticipants}
            onChange={(event) => setMaxParticipants(event.target.value)}
            error={fieldErrorFrom(create.error, '/maxParticipants')}
            // Il contratto è esplicito: non serve una potenza di due, i bye del
            // primo turno coprono qualunque numero. Dirlo qui evita che chi
            // organizza si autolimiti a 8 o 16 per prudenza.
            hint={`Da ${MIN_PARTICIPANTS} a ${MAX_PARTICIPANTS}. Non deve essere una potenza di due: i turni di riposo coprono qualunque numero.`}
          />
        </div>

        {/* Multi-selezione: un solo valore = mono-piattaforma, più valori =
            cross-platform. È il campo che decide chi può iscriversi. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-fg">
            Piattaforme ammesse
          </legend>
          <p className="text-xs text-muted">
            Una squad è eleggibile se la sua piattaforma è fra queste. Almeno
            una.
          </p>
          <div className="flex flex-wrap gap-4">
            {PLATFORMS.map((platform) => (
              <label
                key={platform}
                className="flex min-h-11 items-center gap-2 text-fg"
              >
                <input
                  type="checkbox"
                  name="allowedPlatforms"
                  checked={platforms.includes(platform)}
                  onChange={() => togglePlatform(platform)}
                  className="size-4 accent-brand"
                />
                {platform}
              </label>
            ))}
          </div>
          {fieldErrorFrom(create.error, '/allowedPlatforms') !== undefined && (
            <p role="alert" className="text-sm text-danger">
              {fieldErrorFrom(create.error, '/allowedPlatforms')}
            </p>
          )}
        </fieldset>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            label="Prezzo del biglietto"
            name="ticketPrice"
            type="number"
            inputMode="numeric"
            min={0}
            required
            value={ticketPrice}
            onChange={(event) => setTicketPrice(event.target.value)}
            error={fieldErrorFrom(create.error, '/ticketPrice')}
            hint={
              Number.isFinite(price) && price === 0
                ? 'Zero: il torneo è gratuito e non muove token.'
                : `In token. Ora: ${ticketPriceLabel(price)}.`
            }
          />

          <Select
            label="Divisione del montepremi"
            name="prizeScheme"
            value={prizeScheme}
            options={PRIZE_OPTIONS}
            onChange={setPrizeScheme}
            error={fieldErrorFrom(create.error, '/prizeScheme')}
          />
        </div>

        {/* Detto prima, non scoperto dopo: dall'apertura delle iscrizioni
            questi due campi non si toccano più (ADR-007 D6). */}
        <p className="text-sm text-muted">
          Il torneo nasce chiuso: le iscrizioni si aprono con un comando a
          parte. Prezzo e divisione del montepremi non si potranno più cambiare
          da quel momento.
        </p>

        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creazione…' : 'Crea il torneo'}
        </Button>
      </form>

      <Link
        to="/tournaments"
        search={{ page: FIRST_PAGE }}
        className="text-sm text-brand underline"
      >
        Torna all&apos;elenco dei tornei
      </Link>
    </Layout>
  );
}

function hasFieldDetail(error: unknown): boolean {
  return FIELD_PATHS.some((path) => fieldErrorFrom(error, path) !== undefined);
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Crea un torneo</h1>
      {children}
    </section>
  );
}
