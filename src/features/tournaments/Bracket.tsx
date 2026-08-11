import { useLayoutEffect, useRef } from 'react';

import {
  currentRoundIndex,
  groupByRound,
  isBye
} from '@/features/tournaments/bracket-layout';
import { squadLabel } from '@/features/tournaments/queries';
import type { BracketNode } from '@/features/tournaments/queries';

/**
 * Il tabellone.
 *
 * **Puro**: prende i nodi e li rende. Nessun fetch, nessun import di query —
 * così si può provare con scenari sintetici senza montare mezza applicazione,
 * ed è il modo in cui i suoi test lo esercitano.
 *
 * **Niente linee di connessione fra le colonne**, ed è una rinuncia dichiarata
 * per la v1: disegnarle in SVG significa misurare le posizioni dopo il layout e
 * ridisegnare a ogni scroll o ridimensionamento, per un'informazione che
 * l'adiacenza e l'ordine già danno. Si riapre con l'identità visiva.
 */

export interface BracketProps {
  nodes: readonly BracketNode[];
  /**
   * Come si chiama una squad. Il contratto non dà i nomi — nel bracket ci sono
   * solo id — quindi il default è la forma corta; il chiamante può passare di
   * meglio il giorno che il backend lo darà, senza toccare questo file.
   */
  labelFor?: (squadId: string) => string;
}

export function Bracket({ nodes, labelFor = squadLabel }: BracketProps) {
  const rounds = groupByRound(nodes);
  const current = currentRoundIndex(rounds);
  const scroller = useRef<HTMLOListElement>(null);

  /**
   * Lo scorrimento iniziale sul turno corrente, in `useLayoutEffect` e non in
   * `useEffect`: il browser dipinge **dopo** questo hook, quindi la colonna
   * giusta è già in posizione al primo fotogramma e non si vede il salto.
   * `scrollLeft` diretto, non `scrollIntoView`, che porterebbe con sé anche lo
   * scroll verticale della pagina e la strapperebbe da dove l'utente è.
   */
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return;

    const column = element.children[current];
    if (!(column instanceof HTMLElement)) return;

    element.scrollLeft = column.offsetLeft - element.offsetLeft;
  }, [current]);

  if (rounds.length === 0) return null;

  return (
    <ol
      ref={scroller}
      // Nominata: dentro c'è una lista per ogni turno, e senza un nome sul
      // contenitore chi naviga per landmark trova solo «lista, lista, lista».
      aria-label="Tabellone"
      // Mobile-first: colonne che scorrono con lo snap, e su schermi larghi
      // (`md`, il breakpoint già in uso) tutte affiancate senza scorrere se
      // ci stanno.
      className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
      data-current-round={rounds[current]?.round}
    >
      {rounds.map((round, index) => (
        <li
          key={round.round}
          className="flex w-64 shrink-0 snap-start flex-col gap-2 md:w-56"
          aria-current={index === current ? 'step' : undefined}
        >
          <h3 className="text-sm font-semibold text-muted">{round.title}</h3>
          <ol className="flex flex-col gap-2">
            {round.matches.map((match) => (
              <li key={`${match.round}-${match.matchIndex}`}>
                <Match node={match} labelFor={labelFor} />
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/**
 * Un incontro.
 *
 * Un nodo con **un solo** partecipante al primo turno è un **bye**: la squad
 * riposa e passa. Non si rende come un match con uno slot vuoto — sarebbe un
 * incontro fantasma contro nessuno, e chi legge cercherebbe l'avversario.
 */
function Match({
  node,
  labelFor
}: {
  node: BracketNode;
  labelFor: (squadId: string) => string;
}) {
  const present = [node.squadA, node.squadB].filter(
    (id): id is string => id !== undefined
  );

  if (isBye(node)) {
    const [squadId] = present;
    return (
      <div className="flex min-h-11 flex-col gap-1 rounded-md border border-border bg-surface px-3 py-2 text-sm">
        <Slot squadId={squadId} labelFor={labelFor} />
        <span className="text-xs text-muted">Riposo: passa al turno dopo</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-surface px-3 py-2 text-sm">
      <Slot
        squadId={node.squadA}
        labelFor={labelFor}
        isWinner={node.winner !== undefined && node.winner === node.squadA}
        isLoser={node.winner !== undefined && node.winner !== node.squadA}
      />
      <Slot
        squadId={node.squadB}
        labelFor={labelFor}
        isWinner={node.winner !== undefined && node.winner === node.squadB}
        isLoser={node.winner !== undefined && node.winner !== node.squadB}
      />
      <MatchStatus status={node.status} />
    </div>
  );
}

/**
 * Uno slot dell'incontro.
 *
 * Il vincitore **non** è marcato dal solo colore: ha il peso del testo, un
 * bordo, e soprattutto la parola «vincitore» letta dai lettori di schermo. La
 * stessa regola del `Badge`, per lo stesso motivo — chi non distingue i colori
 * deve leggere lo stesso esito.
 */
function Slot({
  squadId,
  labelFor,
  isWinner = false,
  isLoser = false
}: {
  squadId: string | undefined;
  labelFor: (squadId: string) => string;
  isWinner?: boolean;
  isLoser?: boolean;
}) {
  if (squadId === undefined) {
    return <span className="text-muted italic">Da definire</span>;
  }

  return (
    <span
      // `title` porta l'id intero: la forma corta serve a stare nella colonna,
      // non a nascondere il dato.
      title={squadId}
      className={[
        'flex items-center justify-between gap-2',
        isWinner ? 'font-semibold text-fg' : '',
        isLoser ? 'text-muted' : ''
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className={
          isWinner
            ? 'border-l-2 border-brand pl-2'
            : 'border-l-2 border-transparent pl-2'
        }
      >
        {labelFor(squadId)}
      </span>
      {isWinner && <span className="sr-only">vincitore</span>}
      {isWinner && (
        <span aria-hidden="true" className="text-xs text-brand">
          ✓
        </span>
      )}
    </span>
  );
}

/** Lo stato dell'incontro a parole: il colore da solo non basta. */
function MatchStatus({ status }: { status: BracketNode['status'] }) {
  if (status === 'completed') return null;

  return (
    <span className="text-xs text-muted">
      {status === 'ready'
        ? 'In attesa di risultato'
        : 'Turno precedente da completare'}
    </span>
  );
}
