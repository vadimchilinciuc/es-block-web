import { render, screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { Bracket } from '@/features/tournaments/Bracket';
import {
  currentRoundIndex,
  groupByRound
} from '@/features/tournaments/bracket-layout';
import type { BracketNode } from '@/features/tournaments/queries';

/**
 * Il tabellone, provato **da solo**: è un componente puro che prende dei nodi e
 * li rende, quindi non serve montare l'applicazione né mockare una risposta.
 * Gli scenari sono sintetici e minimi, uno per forma del tabellone.
 */

const A = 'aaaaaaaaaaaaaaaaaaaa1111';
const B = 'bbbbbbbbbbbbbbbbbbbb2222';
const C = 'cccccccccccccccccccc3333';
const D = 'dddddddddddddddddddd4444';

function node(
  round: number,
  matchIndex: number,
  rest: Partial<BracketNode> = {}
): BracketNode {
  return { round, matchIndex, status: 'pending', ...rest };
}

/** La colonna di un turno, per interrogarla da sola. */
function column(title: string): HTMLElement {
  const heading = screen.getByRole('heading', { name: title });
  const item = heading.closest('li');
  if (item === null) throw new Error(`Colonna «${title}» senza contenitore`);
  return item;
}

describe('due squad, un round solo', () => {
  test('è una finale, non un «Round 1»', () => {
    // Arrange — il nome del turno viene dalla distanza dalla fine, non dal
    // numero: con un round solo, quel round *è* la finale
    render(
      <Bracket
        nodes={[node(1, 0, { squadA: A, squadB: B, status: 'ready' })]}
      />
    );

    // Assert
    expect(screen.getByRole('heading', { name: 'Finale' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Round 1' })).toBeNull();
  });
});

describe('bye al primo turno', () => {
  test('tre squad su quattro slot: chi è solo riposa, e non c’è un match fantasma', () => {
    // Arrange — il primo match ha entrambe, il secondo ha solo C
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, status: 'ready' }),
          node(1, 1, { squadA: C, status: 'pending' }),
          node(2, 0, { status: 'pending' })
        ]}
      />
    );

    // Assert — «riposo», e nessuno slot «da definire» accanto a C: sarebbe un
    // avversario che l'utente si metterebbe a cercare
    const semifinali = column('Semifinali');
    expect(
      within(semifinali).getByText(/Riposo: passa al turno dopo/)
    ).toBeInTheDocument();

    const rigaC = within(semifinali).getByTitle(C).closest('div');
    expect(rigaC).not.toBeNull();
    expect(within(rigaC as HTMLElement).queryByText('Da definire')).toBeNull();
  });
});

describe('torneo in corso', () => {
  test('si parte dal primo turno non completato, non dal principio', () => {
    // Arrange — il primo turno è finito, il secondo no
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, winner: A, status: 'completed' }),
          node(1, 1, { squadA: C, squadB: D, winner: C, status: 'completed' }),
          node(2, 0, { squadA: A, squadB: C, status: 'ready' })
        ]}
      />
    );

    // Assert — la colonna di partenza è dichiarata sul contenitore, ed è
    // quella su cui lo scroll iniziale si posiziona
    expect(screen.getByRole('list', { name: 'Tabellone' })).toHaveAttribute(
      'data-current-round',
      '2'
    );
    expect(column('Finale')).toHaveAttribute('aria-current', 'step');
    expect(column('Semifinali')).not.toHaveAttribute('aria-current');
  });

  test('la funzione di scelta del turno corrente, in isolamento', () => {
    // Arrange
    const rounds = groupByRound([
      node(1, 0, { winner: A, status: 'completed' }),
      node(2, 0, { status: 'ready' }),
      node(3, 0, { status: 'pending' })
    ]);

    // Act & Assert — il primo non-completed
    expect(currentRoundIndex(rounds)).toBe(1);

    // …e a torneo finito si guarda la fine, dov'è il risultato
    const allDone = groupByRound([
      node(1, 0, { winner: A, status: 'completed' }),
      node(2, 0, { winner: A, status: 'completed' })
    ]);
    expect(currentRoundIndex(allDone)).toBe(1);
  });
});

describe('torneo concluso', () => {
  test('il vincitore è marcato e **annunciato**, non solo colorato', () => {
    // Arrange
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, winner: A, status: 'completed' })
        ]}
      />
    );

    // Assert — la parola «vincitore» esiste nel testo accessibile: chi non
    // distingue i colori, o non vede lo schermo, legge lo stesso l'esito
    const vincitore = screen.getByTitle(A);
    expect(within(vincitore).getByText('vincitore')).toBeInTheDocument();

    // …e il perdente non la porta
    const perdente = screen.getByTitle(B);
    expect(within(perdente).queryByText('vincitore')).toBeNull();
  });

  test('l’id intero resta leggibile nel title, la colonna mostra la forma corta', () => {
    // Arrange — il contratto non dà i nomi: 24 esadecimali in una casella non
    // dicono niente, ma il dato non va nascosto
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, winner: A, status: 'completed' })
        ]}
      />
    );

    // Assert
    // Gli ultimi sei caratteri, preceduti da un'ellissi che dice «c'è altro»
    expect(screen.getByTitle(A)).toHaveTextContent('…aa1111');
    expect(screen.queryByText(A)).toBeNull();
  });
});

describe('slot ancora ignoti', () => {
  test('«Da definire», mai una casella vuota', () => {
    // Arrange — la finale di un torneo appena avviato
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, status: 'ready' }),
          node(2, 0, { status: 'pending' })
        ]}
      />
    );

    // Assert — due slot ignoti, entrambi nominati
    const finale = column('Finale');
    expect(within(finale).getAllByText('Da definire')).toHaveLength(2);
    expect(
      within(finale).getByText('Turno precedente da completare')
    ).toBeInTheDocument();
  });

  test('un match pronto lo dice: «In attesa di risultato»', () => {
    // Arrange
    render(
      <Bracket
        nodes={[node(1, 0, { squadA: A, squadB: B, status: 'ready' })]}
      />
    );

    // Assert — lo stato è testo, non solo un colore
    expect(screen.getByText('In attesa di risultato')).toBeInTheDocument();
  });
});

describe('struttura', () => {
  test('colonne e incontri sono liste annidate, navigabili', () => {
    // Arrange
    render(
      <Bracket
        nodes={[
          node(1, 0, { squadA: A, squadB: B, status: 'ready' }),
          node(1, 1, { squadA: C, squadB: D, status: 'ready' }),
          node(2, 0, { status: 'pending' })
        ]}
      />
    );

    // Assert — l'informazione non è affidata al solo layout: c'è una gerarchia
    // di liste che un lettore di schermo può percorrere
    const liste = screen.getAllByRole('list');
    expect(liste.length).toBeGreaterThanOrEqual(3);
    expect(within(column('Semifinali')).getAllByRole('listitem')).toHaveLength(
      2
    );
  });

  test('gli incontri sono ordinati per matchIndex, comunque arrivino', () => {
    // Arrange — nodi in ordine sparso, come potrebbe darli il backend
    const rounds = groupByRound([node(1, 2), node(1, 0), node(1, 1)]);

    // Assert
    expect(rounds[0]?.matches.map((m) => m.matchIndex)).toEqual([0, 1, 2]);
  });
});
