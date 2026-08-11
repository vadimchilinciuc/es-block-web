import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { Button } from '@/components/Button';
import { ConfirmAction } from '@/components/ConfirmAction';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import {
  useAssignReferee,
  useCancelTournament,
  useOpenRegistration,
  useRegisterSquad,
  useStartTournament,
  useWithdrawSquad
} from '@/features/tournaments/mutations';
import { ticketPriceLabel } from '@/features/tournaments/queries';
import type { Tournament } from '@/features/tournaments/queries';
import { Balance } from '@/features/wallet/Balance';
import { fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';
import { insufficientFundsMessage } from '@/features/tournaments/errors';

/**
 * Le azioni sul torneo: quelle di chi lo organizza e quelle di chi ci gioca.
 *
 * Stanno **fuori** dal file della rotta perché sono tante e hanno ciascuna il
 * proprio stato, e **fuori** da `Bracket.tsx` perché quello resta puro. La
 * pagina compone; qui c'è cosa succede quando si preme.
 *
 * Chi può cosa si deriva dai **fatti del dato** — `creatorId`, `refereeIds`,
 * `participants`, `status` — mai da un ruolo dedotto altrove. Uno stato in cui
 * un'azione non esiste (`start` su un torneo `draft`) la fa sparire: un
 * comando che il contratto rifiuterebbe **sempre** è una promessa falsa. Ma
 * dentro lo stato giusto l'azione si mostra e a decidere è il backend.
 */

const CONFIRM_START = 'start';
const CONFIRM_CANCEL = 'cancel';
const CONFIRM_REGISTER = 'register';
const CONFIRM_WITHDRAW = 'withdraw';

export function Section({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * I comandi del creatore, per stato del torneo.
 *
 * `draft` → apri le iscrizioni. `registration` → avvia. Sempre, tranne a
 * torneo concluso → annulla, e assegna un arbitro.
 */
export function CreatorActions({ tournament }: { tournament: Tournament }) {
  const [confirming, setConfirming] = useState<string | null>(null);

  const open = useOpenRegistration(tournament.id);
  const start = useStartTournament(tournament.id);
  const cancel = useCancelTournament(tournament.id);

  const isDraft = tournament.status === 'draft';
  const isRegistration = tournament.status === 'registration';
  // Un torneo concluso è immutabile (`ADR-006` D9), e uno già annullato non si
  // annulla due volte.
  const canCancel =
    tournament.status !== 'completed' && tournament.status !== 'cancelled';

  return (
    <Section title="Gestione del torneo">
      {isDraft && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            Il torneo è chiuso: nessuno può iscriversi finché non apri le
            iscrizioni.
          </p>
          {open.error !== null && (
            <FormAlert>{formErrorMessage(open.error)}</FormAlert>
          )}
          {/* Un click: aprire le iscrizioni non muove denaro e si può
              annullare annullando il torneo. */}
          <Button onClick={() => open.mutate()} disabled={open.isPending}>
            {open.isPending ? 'Apertura…' : 'Apri le iscrizioni'}
          </Button>
        </div>
      )}

      {isRegistration && (
        <div className="flex flex-col gap-2">
          {start.error !== null && (
            <FormAlert>{formErrorMessage(start.error)}</FormAlert>
          )}
          <ConfirmAction
            label="Avvia il torneo"
            question="Avviare il torneo? Il sorteggio genera il tabellone e le iscrizioni si chiudono: non si torna indietro."
            confirmLabel="Sì, avvia"
            pending={start.isPending}
            pendingLabel="Avvio…"
            open={confirming === CONFIRM_START}
            onOpen={() => setConfirming(CONFIRM_START)}
            onCancel={() => setConfirming(null)}
            onConfirm={() =>
              start.mutate(undefined, { onSuccess: () => setConfirming(null) })
            }
          />
        </div>
      )}

      <RefereeForm tournament={tournament} />

      {canCancel && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          {cancel.error !== null && (
            <FormAlert>{formErrorMessage(cancel.error)}</FormAlert>
          )}
          <ConfirmAction
            label="Annulla il torneo"
            // Il contratto **non dice** se i biglietti tornano indietro. La
            // domanda non lo afferma e non lo nega: promettere un rimborso che
            // non arriva è peggio di non parlarne, e negarne uno che invece
            // arriva lo è altrettanto.
            question={
              tournament.ticketPrice > 0
                ? 'Annullare il torneo? Non si riapre. Le squad iscritte hanno pagato il biglietto: controlla con l’assistenza come vengono trattati i rimborsi.'
                : 'Annullare il torneo? Non si riapre.'
            }
            confirmLabel="Sì, annulla il torneo"
            pending={cancel.isPending}
            pendingLabel="Annullamento…"
            open={confirming === CONFIRM_CANCEL}
            onOpen={() => setConfirming(CONFIRM_CANCEL)}
            onCancel={() => setConfirming(null)}
            onConfirm={() =>
              cancel.mutate({}, { onSuccess: () => setConfirming(null) })
            }
          />
        </div>
      )}
    </Section>
  );
}

/**
 * L'assegnazione di un arbitro, per id di profilo incollato — stesso pattern e
 * stesso limite dell'invito di FE-M2b: una ricerca utenti non esiste ancora.
 *
 * La conseguenza va detta **prima**: dal primo arbitro assegnato il creatore
 * non può più inserire risultati, e riceve `403` anche sui propri tornei
 * (`ADR-006` D8). Scoprirlo dopo, con un rifiuto su un torneo proprio, sarebbe
 * incomprensibile.
 */
function RefereeForm({ tournament }: { tournament: Tournament }) {
  const assign = useAssignReferee(tournament.id);
  const [refereeId, setRefereeId] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    assign.mutate(
      { refereeId: refereeId.trim() },
      { onSuccess: () => setRefereeId('') }
    );
  }

  const fieldError = fieldErrorFrom(assign.error, '/refereeId');
  const headline =
    assign.error !== null && fieldError === undefined
      ? formErrorMessage(assign.error)
      : undefined;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-3 border-t border-border pt-3"
    >
      <p className="text-sm text-muted">
        {tournament.refereeIds.length === 0
          ? 'Nessun arbitro assegnato: i risultati li inserisci tu. Dal primo arbitro in poi, li inseriranno solo gli arbitri.'
          : `Arbitri assegnati: ${tournament.refereeIds.length}. I risultati li inseriscono loro.`}
      </p>

      {headline !== undefined && <FormAlert>{headline}</FormAlert>}

      <FormField
        label="Identificativo dell’arbitro"
        name="refereeId"
        required
        value={refereeId}
        onChange={(event) => setRefereeId(event.target.value)}
        error={fieldError}
        hint="Il codice di 24 caratteri del profilo. Deve già avere il ruolo Referee: una ricerca per nome non c’è ancora."
      />

      <Button
        type="submit"
        tone="ghost"
        disabled={assign.isPending || refereeId.trim().length === 0}
      >
        {assign.isPending ? 'Assegnazione…' : 'Assegna arbitro'}
      </Button>
    </form>
  );
}

/**
 * Iscrizione e ritiro, per il leader di una squad.
 *
 * **Con quale squad?** Il contratto vuole uno `squadId` e non offre nessuna
 * rotta «le mie squad»: non c'è modo, oggi, di elencare le squad di cui si è
 * leader. Il campo accetta l'id incollato e lo dice; la lacuna è nel tracker.
 */
export function ParticipationActions({
  tournament
}: {
  tournament: Tournament;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [squadId, setSquadId] = useState('');

  const register = useRegisterSquad(tournament.id);
  const withdraw = useWithdrawSquad(tournament.id);

  const isFree = tournament.ticketPrice === 0;
  const trimmed = squadId.trim();

  function doRegister() {
    register.mutate(
      { squadId: trimmed },
      {
        onSuccess: () => {
          setConfirming(null);
          setSquadId('');
        }
      }
    );
  }

  // Sul `409` di fondi insufficienti il backend manda il saldo nei `details`:
  // quando c'è, il messaggio calcolato («ti mancano N token») vince su quello
  // grezzo, come la data vince sul cooldown in FE-M2b.
  const registerError =
    register.error === null
      ? undefined
      : (insufficientFundsMessage(register.error, tournament.ticketPrice) ??
        fieldErrorFrom(register.error, '/squadId') ??
        formErrorMessage(register.error));

  return (
    <Section title="La tua squad">
      <FormField
        label="Identificativo della squad"
        name="squadId"
        value={squadId}
        onChange={(event) => setSquadId(event.target.value)}
        hint="Il codice di 24 caratteri che compare nell’indirizzo della pagina della squad. Devi esserne il leader: l’iscrizione impegna la squad."
      />

      {registerError !== undefined && <FormAlert>{registerError}</FormAlert>}

      {isFree ? (
        // Gratuito: un click. Non c'è niente da confermare, perché non c'è
        // niente da perdere — e il ritiro è ammesso finché le iscrizioni sono
        // aperte.
        <Button
          onClick={doRegister}
          disabled={register.isPending || trimmed.length === 0}
        >
          {register.isPending ? 'Iscrizione…' : 'Iscrivi la tua squad'}
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          {confirming === CONFIRM_REGISTER ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium text-fg">
                {`Iscrivere la squad? L’iscrizione costa ${ticketPriceLabel(tournament.ticketPrice)}.`}
              </p>
              {/* Il prezzo e il saldo, insieme, prima del click. Il bottone
                  **non** si disabilita se il saldo sembra insufficiente: a
                  decidere è il backend, e un conto fatto qui potrebbe essere
                  vecchio di un minuto. Il numero però è lì. */}
              <Balance />
              <div className="flex flex-wrap gap-2">
                <Button onClick={doRegister} disabled={register.isPending}>
                  {register.isPending ? 'Iscrizione…' : 'Sì, iscrivi e paga'}
                </Button>
                <Button tone="ghost" onClick={() => setConfirming(null)}>
                  Annulla
                </Button>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => setConfirming(CONFIRM_REGISTER)}
              disabled={trimmed.length === 0}
            >
              {`Iscrivi la tua squad — ${ticketPriceLabel(tournament.ticketPrice)}`}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <p className="text-sm text-muted">
          Il ritiro è ammesso solo finché le iscrizioni sono aperte: a torneo
          avviato la squad è dentro un tabellone.
        </p>

        {withdraw.error !== null && (
          <FormAlert>{formErrorMessage(withdraw.error)}</FormAlert>
        )}

        <ConfirmAction
          label="Ritira la squad"
          // Anche qui il contratto tace sui rimborsi, e la domanda non inventa.
          question={
            isFree
              ? 'Ritirare la squad dal torneo?'
              : 'Ritirare la squad dal torneo? Il biglietto è già stato pagato: controlla con l’assistenza come vengono trattati i rimborsi.'
          }
          confirmLabel="Sì, ritira"
          pending={withdraw.isPending}
          pendingLabel="Ritiro…"
          open={confirming === CONFIRM_WITHDRAW}
          onOpen={() => setConfirming(CONFIRM_WITHDRAW)}
          onCancel={() => setConfirming(null)}
          onConfirm={() =>
            withdraw.mutate(
              { squadId: trimmed },
              { onSuccess: () => setConfirming(null) }
            )
          }
        />
      </div>
    </Section>
  );
}
