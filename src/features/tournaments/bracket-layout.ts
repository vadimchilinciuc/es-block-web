import type { BracketNode } from '@/features/tournaments/queries';

/**
 * La logica di disposizione del tabellone, separata dal componente che lo
 * disegna: sono funzioni pure su dati, si provano senza montare nulla, e
 * tenerle nel file del componente romperebbe il fast refresh (un modulo che
 * esporta anche non-componenti perde l'aggiornamento a caldo).
 */

/**
 * I nomi dei turni si derivano dalla **distanza dalla fine**, non dal numero:
 * l'ultimo round è la finale che sia il terzo o il sesto. Oltre i quarti si
 * ricade sul numero, perché «ottavi», «sedicesimi» e via scendendo diventano
 * parole che nessuno conta più a colpo d'occhio.
 */
const ROUND_NAMES = ['Finale', 'Semifinali', 'Quarti'] as const;

export interface BracketRound {
  round: number;
  title: string;
  matches: BracketNode[];
}

/** I nodi raggruppati per turno e ordinati per `matchIndex`. */
export function groupByRound(nodes: readonly BracketNode[]): BracketRound[] {
  const byRound = new Map<number, BracketNode[]>();
  for (const node of nodes) {
    const bucket = byRound.get(node.round);
    if (bucket === undefined) byRound.set(node.round, [node]);
    else bucket.push(node);
  }

  const numbers = [...byRound.keys()].sort((a, b) => a - b);

  return numbers.map((round, index) => {
    const fromEnd = numbers.length - 1 - index;
    const named = ROUND_NAMES[fromEnd];

    return {
      round,
      title: named ?? `Round ${round}`,
      matches: (byRound.get(round) ?? [])
        .slice()
        .sort((a, b) => a.matchIndex - b.matchIndex)
    };
  });
}

/**
 * Il turno da cui partire guardando: il **primo che non è ancora finito**.
 *
 * Chi apre il tabellone da un telefono vuole sapere dove siamo, non
 * ripercorrere la storia dal primo turno. Se è tutto completato si parte dalla
 * fine, che è dov'è il risultato.
 */
export function currentRoundIndex(rounds: readonly BracketRound[]): number {
  const index = rounds.findIndex((round) =>
    round.matches.some((match) => match.status !== 'completed')
  );
  return index === -1 ? Math.max(0, rounds.length - 1) : index;
}

/**
 * Un nodo con **un solo** partecipante al primo turno è un bye: la squad
 * riposa e passa. Non è un incontro con uno slot vuoto — quello sarebbe un
 * match fantasma contro nessuno, e chi legge cercherebbe l'avversario.
 */
export function isBye(node: BracketNode): boolean {
  const present = [node.squadA, node.squadB].filter(
    (id) => id !== undefined
  ).length;
  return present === 1 && node.round === 1;
}
