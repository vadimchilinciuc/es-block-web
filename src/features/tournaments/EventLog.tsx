import { useState } from 'react';

import { Button } from '@/components/Button';
import { Pagination } from '@/components/Pagination';
import { useTournamentEvents } from '@/features/tournaments/mutations';
import {
  EVENT_LABELS,
  PAYOUT_ANOMALY,
  squadLabel
} from '@/features/tournaments/queries';
import type { TournamentEvent } from '@/features/tournaments/mutations';
import { ApiError, formErrorMessage } from '@/lib/api/errors';
import { FIRST_PAGE, pageCount } from '@/lib/pagination';

/**
 * Lo storico del torneo: la sua cronaca, non un elenco di notifiche.
 *
 * **Non è pubblico**, e il contratto spiega perché: contiene correzioni,
 * annullamenti e il nome di chi ha fatto cosa — «pubblicarlo significherebbe
 * pubblicare l'istruttoria insieme alla sentenza». Lo leggono creatore, arbitri
 * e Admin; a chiunque altro il backend risponde `403`.
 *
 * La pagina lo monta solo per chi i fatti del dato autorizzano, ma il `403`
 * resta gestito: quella deduzione è del client, e il backend è l'unico a
 * decidere davvero — un Admin, per esempio, il client non lo riconosce.
 */
const FORBIDDEN = 403;

export function EventLog({ tournamentId }: { tournamentId: string }) {
  const [page, setPage] = useState(FIRST_PAGE);
  const events = useTournamentEvents(tournamentId, { page });

  if (events.isPending) {
    return (
      <Section>
        <p className="text-sm text-muted">Caricamento dello storico…</p>
      </Section>
    );
  }

  if (events.isError) {
    const status =
      events.error instanceof ApiError ? events.error.statusCode : undefined;

    return (
      <Section>
        {/* Sobrio: non è un errore, è un permesso che non c'è. Chi legge non
            deve pensare di aver rotto qualcosa. */}
        <p className="text-sm text-muted">
          {status === FORBIDDEN
            ? 'Lo storico è riservato a chi organizza e a chi arbitra questo torneo.'
            : formErrorMessage(events.error)}
        </p>
        {status === undefined && (
          <Button tone="ghost" onClick={() => void events.refetch()}>
            Riprova
          </Button>
        )}
      </Section>
    );
  }

  const { data, total, limit } = events.data;
  const pages = pageCount(total, limit);

  return (
    <Section>
      {data.length === 0 ? (
        <p className="text-sm text-muted">Nessun evento registrato.</p>
      ) : (
        <>
          <ol className="flex flex-col gap-2">
            {data.map((event) => (
              <li key={event.id}>
                <EventRow event={event} />
              </li>
            ))}
          </ol>

          {pages > FIRST_PAGE && (
            <Pagination
              page={page}
              pageCount={pages}
              onPageChange={setPage}
              label="Paginazione dello storico"
            />
          )}
        </>
      )}
    </Section>
  );
}

/**
 * Una riga di cronaca — o un **allarme**.
 *
 * `payout_anomaly` non è un evento come gli altri: segnala una discrepanza sul
 * montepremi, si risolve **solo** per via amministrativa (`ADR-007` D3), e
 * quindi si rende in tono `danger` e **senza nessuna azione accanto**. Un
 * bottone lì prometterebbe un rimedio che il frontend non ha.
 */
function EventRow({ event }: { event: TournamentEvent }) {
  const isAnomaly = event.type === PAYOUT_ANOMALY;

  return (
    <div
      // `role="alert"` solo sull'anomalia: è l'unica riga che vuole essere
      // annunciata invece che letta quando si arriva.
      {...(isAnomaly ? { role: 'alert' } : {})}
      className={`flex flex-col gap-1 rounded-md border px-3 py-2 text-sm ${
        isAnomaly ? 'border-danger/40 bg-danger/10' : 'border-border bg-surface'
      }`}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-2">
        <span
          className={isAnomaly ? 'font-semibold text-danger' : 'font-medium'}
        >
          {EVENT_LABELS[event.type]}
        </span>
        <span className="text-xs text-muted">{formatMoment(event.at)}</span>
      </span>

      {isAnomaly && (
        <span className="text-xs text-danger">
          Se ne occupa l&apos;amministrazione: non c&apos;è niente da fare da
          questa pagina.
        </span>
      )}

      {/* Chi ha agito: il contratto dice che «non è mai anonima». In mancanza
          di una lettura dei nomi si mostra la forma corta dell'id, come nel
          tabellone. */}
      <span className="text-xs text-muted" title={event.actorId}>
        di {squadLabel(event.actorId)}
      </span>
    </div>
  );
}

/** Data e ora: nello storico l'ora conta, a differenza del cooldown. */
function formatMoment(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('it-IT');
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h2 className="text-lg font-semibold">Storico del torneo</h2>
      {children}
    </section>
  );
}
