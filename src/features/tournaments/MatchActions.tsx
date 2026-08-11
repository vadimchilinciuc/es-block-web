import { useState } from 'react';

import { ConfirmAction } from '@/components/ConfirmAction';
import { FormAlert } from '@/components/FormAlert';
import { Select } from '@/components/Select';
import { groupByRound } from '@/features/tournaments/bracket-layout';
import {
  matchRefOf,
  useCorrectResult,
  useRecordResult
} from '@/features/tournaments/mutations';
import { squadLabel } from '@/features/tournaments/queries';
import type { BracketNode, Tournament } from '@/features/tournaments/queries';
import { formErrorMessage } from '@/lib/api/errors';

/**
 * Registrare e correggere i risultati.
 *
 * Sta **sotto** il tabellone, non dentro: `Bracket` resta puro — e comandi
 * infilati nelle caselle di colonne che già scorrono in orizzontale sarebbero
 * illeggibili su un telefono. Qui sono un elenco verticale, uno per match, con
 * il nome del turno accanto perché «Semifinali · incontro 1» dice dove siamo
 * meglio di `1-0`.
 *
 * Chi può registrare non lo decide questo componente: lo decide la pagina, dai
 * fatti del dato (`refereeIds` vuoto → il creatore, altrimenti gli arbitri).
 */
export function MatchActions({ tournament }: { tournament: Tournament }) {
  const rounds = groupByRound(tournament.bracket);

  // Solo i match che hanno **due** partecipanti noti: su un bye non c'è
  // risultato da registrare, e su un match `pending` non si sa ancora chi
  // gioca.
  const playable = rounds.flatMap((round) =>
    round.matches
      .filter(
        (match) => match.squadA !== undefined && match.squadB !== undefined
      )
      .filter(
        (match) => match.status === 'ready' || match.status === 'completed'
      )
      .map((match) => ({ match, title: round.title }))
  );

  if (playable.length === 0) {
    return (
      <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <h2 className="text-lg font-semibold">Risultati</h2>
        <p className="text-sm text-muted">
          Nessun incontro pronto: i partecipanti arrivano dai turni precedenti.
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h2 className="text-lg font-semibold">Risultati</h2>
      <ul className="flex flex-col gap-4">
        {playable.map(({ match, title }) => (
          <li key={matchRefOf(match)}>
            <MatchRow
              tournamentId={tournament.id}
              node={match}
              roundTitle={title}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MatchRow({
  tournamentId,
  node,
  roundTitle
}: {
  tournamentId: string;
  node: BracketNode;
  roundTitle: string;
}) {
  const record = useRecordResult(tournamentId);
  const correct = useCorrectResult(tournamentId);

  const matchRef = matchRefOf(node);
  const isCompleted = node.status === 'completed';
  // Una correzione parte dal risultato che c'è: si cambia, non si riscrive da
  // zero. Il default è quindi il vincitore attuale.
  const [winner, setWinner] = useState(node.winner ?? node.squadA ?? '');
  const [confirming, setConfirming] = useState(false);

  const mutation = isCompleted ? correct : record;
  const options = [node.squadA, node.squadB]
    .filter((id): id is string => id !== undefined)
    .map((id) => ({ value: id, label: squadLabel(id) }));

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">
        {roundTitle} · incontro {node.matchIndex + 1}
        <span className="ml-2 font-normal text-muted">({matchRef})</span>
      </p>

      {mutation.error !== null && (
        <FormAlert>{formErrorMessage(mutation.error)}</FormAlert>
      )}

      <Select
        label="Squad vincitrice"
        name={`winner-${matchRef}`}
        value={winner}
        options={options}
        onChange={setWinner}
        disabled={confirming}
      />

      <ConfirmAction
        label={isCompleted ? 'Correggi il risultato' : 'Registra il risultato'}
        // Due testi distinti perché sono due gesti distinti: il primo fa
        // avanzare il tabellone, il secondo interviene su una partita già
        // archiviata — e il contratto lo ammette solo finché nessun match a
        // valle è stato deciso.
        question={
          isCompleted
            ? `Correggere il risultato registrato di ${roundTitle.toLowerCase()} · incontro ${node.matchIndex + 1}? La correzione non cancella l’evento sbagliato: ne aggiunge uno che lo cita, e resta nello storico.`
            : `Registrare ${squadLabel(winner)} come vincitrice? Il tabellone avanza, e il turno successivo si popola.`
        }
        confirmLabel={isCompleted ? 'Sì, correggi' : 'Sì, registra'}
        pending={mutation.isPending}
        pendingLabel="Invio…"
        open={confirming}
        onOpen={() => setConfirming(true)}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          mutation.mutate(
            { matchRef, body: { winnerSquadId: winner } },
            { onSuccess: () => setConfirming(false) }
          )
        }
      />
    </div>
  );
}
