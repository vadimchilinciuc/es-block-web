import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  API_BASE,
  bodyOf,
  callsTo,
  fetchMock,
  jsonResponse,
  mountApp,
  routeFetch
} from '@/test/harness';

/**
 * Le azioni sui tornei — FE-M3b.
 *
 * Il filo che tiene insieme questi test: **chi può cosa si deriva dai fatti del
 * dato**, e le regole restano al backend. Il creatore vede i comandi che il suo
 * stato prevede; l'arbitro vede i risultati e non la gestione; chi si iscrive
 * vede prezzo e saldo prima di pagare, ma il bottone non si disabilita perché
 * a decidere se il saldo basta è il server.
 */

const TOURNAMENTS_PATH = '/api/public/v1/tournaments';
const REFRESH_PATH = '/api/public/v1/auth/refresh-token';
const PROFILE_PATH = '/api/public/v1/profile';
const WALLET_PATH = '/api/public/v1/wallet';

const TID = 'torneo-1';
const DETAIL_PATH = `${TOURNAMENTS_PATH}/${TID}`;
const CREATOR_ID = 'aaaaaaaaaaaaaaaaaaaa0001';
const REFEREE_ID = 'aaaaaaaaaaaaaaaaaaaa0002';
const OUTSIDER_ID = 'aaaaaaaaaaaaaaaaaaaa0003';
const SQUAD_A = 'bbbbbbbbbbbbbbbbbbbb1111';
const SQUAD_B = 'bbbbbbbbbbbbbbbbbbbb2222';

const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

function profile(id: string) {
  return {
    id,
    username: 'utente',
    email: 'utente@example.com',
    roles: ['Player'],
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z'
  };
}

function tournament(overrides: Record<string, unknown> = {}) {
  return {
    id: TID,
    name: 'Coppa di Primavera',
    game: 'valorant',
    allowedPlatforms: ['PC'],
    creatorId: CREATOR_ID,
    refereeIds: [],
    status: 'draft',
    maxParticipants: 8,
    ticketPrice: 0,
    prizeScheme: 'winner_takes_all',
    prizePool: 0,
    participants: [],
    bracket: [],
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
    ...overrides
  };
}

/** Le risposte comuni: sessione, torneo, profilo, saldo. */
function base(
  who: string,
  t: Record<string, unknown>,
  extra: Record<string, Response | ((r: Request) => Response)> = {}
) {
  return {
    [`POST ${REFRESH_PATH}`]: jsonResponse(200, { accessToken: OPAQUE_ACCESS }),
    [`GET ${DETAIL_PATH}`]: jsonResponse(200, t),
    [`GET ${PROFILE_PATH}`]: jsonResponse(200, profile(who)),
    [`GET ${WALLET_PATH}`]: jsonResponse(200, {
      balance: 100,
      transactions: { data: [], page: 1, limit: 20, total: 0 }
    }),
    [`GET ${DETAIL_PATH}/events`]: jsonResponse(200, {
      data: [],
      page: 1,
      limit: 20,
      total: 0
    }),
    ...extra
  };
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('creazione di un torneo', () => {
  test('il corpo è quello del contratto, e a successo si atterra sul torneo', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      ...base(CREATOR_ID, tournament()),
      [`POST ${TOURNAMENTS_PATH}`]: jsonResponse(201, tournament())
    });

    // Act
    const { router } = await mountApp('/tournaments/new', {
      refreshToken: OPAQUE_REFRESH
    });
    await user.type(
      await screen.findByLabelText(/Nome del torneo/),
      'Coppa di Primavera'
    );
    await user.selectOptions(screen.getByLabelText('Gioco'), 'valorant');
    await user.clear(screen.getByLabelText(/Numero massimo di squad/));
    await user.type(screen.getByLabelText(/Numero massimo di squad/), '8');
    await user.click(screen.getByRole('button', { name: 'Crea il torneo' }));

    // Assert
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/tournaments/${TID}`);
    });

    const posted = callsTo(TOURNAMENTS_PATH).filter((r) => r.method === 'POST');
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({
      name: 'Coppa di Primavera',
      game: 'valorant',
      allowedPlatforms: ['PC'],
      maxParticipants: 8,
      ticketPrice: 0,
      prizeScheme: 'winner_takes_all'
    });
  });

  test('il 400 del backend finisce sul campo che lo ha causato', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      ...base(CREATOR_ID, tournament()),
      [`POST ${TOURNAMENTS_PATH}`]: jsonResponse(400, {
        statusCode: 400,
        error: 'Bad Request',
        message: 'body/name must NOT have fewer than 3 characters',
        details: [{ path: '/name', message: 'almeno 3 caratteri' }]
      })
    });

    // Act
    await mountApp('/tournaments/new', { refreshToken: OPAQUE_REFRESH });
    await user.type(await screen.findByLabelText(/Nome del torneo/), 'AB');
    await user.click(screen.getByRole('button', { name: 'Crea il torneo' }));

    // Assert
    expect(await screen.findByText('almeno 3 caratteri')).toBeInTheDocument();
    expect(screen.getByLabelText(/Nome del torneo/)).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  test('il link «Crea un torneo» c’è con la sessione e non da anonimo', async () => {
    // Arrange
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, {
        data: [tournament()],
        page: 1,
        limit: 20,
        total: 1
      }),
      [`GET ${PROFILE_PATH}`]: jsonResponse(200, profile(CREATOR_ID))
    });

    // Act
    await mountApp('/tournaments', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Crea un torneo' })
    ).toHaveAttribute('href', '/tournaments/new');
  });
});

describe('azioni del creatore, per stato', () => {
  test('in draft si aprono le iscrizioni, e non si avvia', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      ...base(CREATOR_ID, tournament({ status: 'draft' })),
      [`POST ${DETAIL_PATH}/open-registration`]: jsonResponse(
        200,
        tournament({ status: 'registration' })
      )
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    const apri = await screen.findByRole('button', {
      name: 'Apri le iscrizioni'
    });

    // Assert — avviare un torneo chiuso il backend lo rifiuterebbe sempre:
    // il comando non c'è
    expect(
      screen.queryByRole('button', { name: 'Avvia il torneo' })
    ).toBeNull();

    // Act — un click, senza conferma: non muove denaro e si annulla annullando
    await user.click(apri);

    // Assert
    expect(callsTo(`${DETAIL_PATH}/open-registration`)).toHaveLength(1);
  });

  test('in registration si avvia, con conferma a due passi', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      ...base(CREATOR_ID, tournament({ status: 'registration' })),
      [`POST ${DETAIL_PATH}/start`]: jsonResponse(
        200,
        tournament({ status: 'in_progress' })
      )
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(
      await screen.findByRole('button', { name: 'Avvia il torneo' })
    );

    // Assert — chiede, e non ha ancora fatto niente
    expect(screen.getByText(/non si torna indietro/)).toBeInTheDocument();
    expect(callsTo(`${DETAIL_PATH}/start`)).toHaveLength(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Sì, avvia' }));

    // Assert
    expect(callsTo(`${DETAIL_PATH}/start`)).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: 'Apri le iscrizioni' })
    ).toBeNull();
  });

  test('a torneo concluso non si annulla né si avvia', async () => {
    // Arrange — `completed` è immutabile (ADR-006 D9)
    routeFetch(base(CREATOR_ID, tournament({ status: 'completed' })));

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Gestione del torneo' });

    // Assert
    expect(
      screen.queryByRole('button', { name: 'Annulla il torneo' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Avvia il torneo' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Apri le iscrizioni' })
    ).toBeNull();
  });

  test('chi non è il creatore non vede nessuna gestione', async () => {
    // Arrange — stesso torneo, altro utente
    routeFetch(base(OUTSIDER_ID, tournament({ status: 'registration' })));

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Coppa di Primavera' });

    // Assert
    expect(
      screen.queryByRole('heading', { name: 'Gestione del torneo' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Avvia il torneo' })
    ).toBeNull();
  });
});

describe('iscrizione della propria squad', () => {
  test('gratuito: un click, e il torneo viene riletto', async () => {
    // Arrange
    const user = userEvent.setup();
    let registered = false;
    routeFetch({
      ...base(OUTSIDER_ID, tournament({ status: 'registration' })),
      [`GET ${DETAIL_PATH}`]: () =>
        jsonResponse(
          200,
          tournament({
            status: 'registration',
            participants: registered
              ? [{ squadId: SQUAD_A, registeredAt: '2026-08-02T10:00:00.000Z' }]
              : []
          })
        ),
      [`POST ${DETAIL_PATH}/register`]: () => {
        registered = true;
        return jsonResponse(200, tournament({ status: 'registration' }));
      }
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo della squad/),
      SQUAD_A
    );
    await user.click(
      screen.getByRole('button', { name: 'Iscrivi la tua squad' })
    );

    // Assert — corpo giusto…
    const posted = callsTo(`${DETAIL_PATH}/register`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ squadId: SQUAD_A });

    // …e il conteggio si aggiorna solo dopo il refetch
    expect(
      await screen.findByRole('heading', { name: 'Squad iscritte (1/8)' })
    ).toBeInTheDocument();
  });

  test('a pagamento: la conferma mostra prezzo e saldo, e il POST parte solo dopo', async () => {
    // Arrange — il saldo viene dal wallet, non da un'ipotesi
    const user = userEvent.setup();
    routeFetch({
      ...base(
        OUTSIDER_ID,
        tournament({ status: 'registration', ticketPrice: 25 })
      ),
      [`POST ${DETAIL_PATH}/register`]: jsonResponse(
        200,
        tournament({ status: 'registration', ticketPrice: 25 })
      )
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo della squad/),
      SQUAD_A
    );
    await user.click(
      screen.getByRole('button', { name: /Iscrivi la tua squad — 25 token/ })
    );

    // Assert — prezzo e saldo insieme, prima di pagare
    expect(
      await screen.findByText(/L’iscrizione costa 25 token/)
    ).toBeInTheDocument();
    expect(await screen.findByText(/Il tuo saldo:/)).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(callsTo(`${DETAIL_PATH}/register`)).toHaveLength(0);

    // Act
    await user.click(
      screen.getByRole('button', { name: 'Sì, iscrivi e paga' })
    );

    // Assert — e il saldo viene riletto: il denaro si è mosso
    expect(callsTo(`${DETAIL_PATH}/register`)).toHaveLength(1);
    await waitFor(() => {
      expect(
        callsTo(WALLET_PATH).filter((r) => r.method === 'GET').length
      ).toBeGreaterThanOrEqual(2);
    });
  });

  test('il bottone non si disabilita quando il saldo sembra insufficiente', async () => {
    // Arrange — saldo 100, biglietto 500: a decidere è il backend, non un
    // conto fatto qui su un dato che può essere vecchio di un minuto
    const user = userEvent.setup();
    routeFetch(
      base(
        OUTSIDER_ID,
        tournament({ status: 'registration', ticketPrice: 500 })
      )
    );

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo della squad/),
      SQUAD_A
    );
    await user.click(
      screen.getByRole('button', { name: /Iscrivi la tua squad — 500 token/ })
    );

    // Assert
    expect(
      await screen.findByRole('button', { name: 'Sì, iscrivi e paga' })
    ).toBeEnabled();
  });

  test('il 409 di fondi insufficienti dice quanti token mancano', async () => {
    // Arrange — il backend manda il saldo nei details: il conto è aritmetica
    // sui suoi numeri, non una regola replicata
    const user = userEvent.setup();
    routeFetch({
      ...base(
        OUTSIDER_ID,
        tournament({ status: 'registration', ticketPrice: 25 })
      ),
      [`POST ${DETAIL_PATH}/register`]: jsonResponse(409, {
        statusCode: 409,
        error: 'Conflict',
        message: 'Fondi insufficienti.',
        details: [{ path: '/squadId', balance: 10 }]
      })
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo della squad/),
      SQUAD_A
    );
    await user.click(
      screen.getByRole('button', { name: /Iscrivi la tua squad — 25 token/ })
    );
    await user.click(
      screen.getByRole('button', { name: 'Sì, iscrivi e paga' })
    );

    // Assert — «ti mancano 15», non «fondi insufficienti»
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Ti mancano 15 token: l’iscrizione ne costa 25 e il tuo saldo è 10.'
    );
    expect(alert).not.toHaveTextContent('Fondi insufficienti.');
  });

  test('il ritiro chiede conferma, e il testo non promette rimborsi', async () => {
    // Arrange — il contratto **non dice** se il biglietto torna indietro:
    // la domanda non lo afferma e non lo nega
    const user = userEvent.setup();
    routeFetch({
      ...base(
        OUTSIDER_ID,
        tournament({ status: 'registration', ticketPrice: 25 })
      ),
      [`POST ${DETAIL_PATH}/withdraw`]: jsonResponse(
        200,
        tournament({ status: 'registration', ticketPrice: 25 })
      )
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo della squad/),
      SQUAD_A
    );
    await user.click(screen.getByRole('button', { name: 'Ritira la squad' }));

    // Assert — non «riavrai i token», non «nessun rimborso»
    const question = screen.getByText(/Ritirare la squad dal torneo\?/);
    expect(question).toHaveTextContent(/come vengono trattati i rimborsi/);
    expect(question).not.toHaveTextContent(/riavrai/i);
    expect(callsTo(`${DETAIL_PATH}/withdraw`)).toHaveLength(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Sì, ritira' }));

    // Assert
    const posted = callsTo(`${DETAIL_PATH}/withdraw`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ squadId: SQUAD_A });
  });
});

describe('risultati', () => {
  const inProgress = tournament({
    status: 'in_progress',
    bracket: [
      {
        round: 1,
        matchIndex: 0,
        status: 'ready',
        squadA: SQUAD_A,
        squadB: SQUAD_B
      }
    ]
  });

  test('il creatore registra il vincitore, e il tabellone si aggiorna dopo', async () => {
    // Arrange — nessun arbitro assegnato: tocca al creatore (ADR-006 D8)
    const user = userEvent.setup();
    let recorded = false;
    const decided = tournament({
      status: 'in_progress',
      bracket: [
        {
          round: 1,
          matchIndex: 0,
          status: 'completed',
          squadA: SQUAD_A,
          squadB: SQUAD_B,
          winner: SQUAD_B
        }
      ]
    });

    routeFetch({
      ...base(CREATOR_ID, inProgress),
      [`GET ${DETAIL_PATH}`]: () =>
        jsonResponse(200, recorded ? decided : inProgress),
      [`POST ${DETAIL_PATH}/matches/1-0/result`]: () => {
        recorded = true;
        return jsonResponse(200, decided);
      }
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.selectOptions(
      await screen.findByLabelText('Squad vincitrice'),
      SQUAD_B
    );
    await user.click(
      screen.getByRole('button', { name: 'Registra il risultato' })
    );
    expect(callsTo(`${DETAIL_PATH}/matches/1-0/result`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Sì, registra' }));

    // Assert — `matchRef` è `round-matchIndex`, e il corpo porta il vincitore
    const posted = callsTo(`${DETAIL_PATH}/matches/1-0/result`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ winnerSquadId: SQUAD_B });

    // …e il vincitore si vede nel tabellone solo dopo il refetch
    await waitFor(() => {
      const bracket = screen.getByRole('list', { name: 'Tabellone' });
      expect(within(bracket).getByText('vincitore')).toBeInTheDocument();
    });
  });

  test('su un match concluso la conferma parla di correzione', async () => {
    // Arrange
    const user = userEvent.setup();
    const decided = tournament({
      status: 'in_progress',
      bracket: [
        {
          round: 1,
          matchIndex: 0,
          status: 'completed',
          squadA: SQUAD_A,
          squadB: SQUAD_B,
          winner: SQUAD_A
        },
        { round: 2, matchIndex: 0, status: 'pending', squadA: SQUAD_A }
      ]
    });
    routeFetch({
      ...base(CREATOR_ID, decided),
      [`POST ${DETAIL_PATH}/matches/1-0/correct`]: jsonResponse(200, decided)
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(
      await screen.findByRole('button', { name: 'Correggi il risultato' })
    );

    // Assert — testo distinto da quello della registrazione
    expect(
      screen.getByText(/non cancella l’evento sbagliato/)
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Sì, correggi' }));

    // Assert
    expect(callsTo(`${DETAIL_PATH}/matches/1-0/correct`)).toHaveLength(1);
  });

  test('con un arbitro assegnato il creatore non registra più', async () => {
    // Arrange — dal primo arbitro il creatore riceve 403 anche sui propri
    // tornei: mostrargli il comando sarebbe una promessa falsa
    routeFetch(
      base(
        CREATOR_ID,
        tournament({
          status: 'in_progress',
          refereeIds: [REFEREE_ID],
          bracket: inProgress.bracket
        })
      )
    );

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Gestione del torneo' });

    // Assert
    expect(screen.queryByRole('heading', { name: 'Risultati' })).toBeNull();
  });

  test('l’arbitro vede i risultati e non la gestione del torneo', async () => {
    // Arrange
    routeFetch(
      base(
        REFEREE_ID,
        tournament({
          status: 'in_progress',
          refereeIds: [REFEREE_ID],
          bracket: inProgress.bracket
        })
      )
    );

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Risultati' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Gestione del torneo' })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Avvia il torneo' })
    ).toBeNull();
  });
});

describe('storico del torneo', () => {
  test('gli eventi si leggono in italiano, e l’anomalia è un allarme senza azioni', async () => {
    // Arrange
    routeFetch({
      ...base(CREATOR_ID, tournament({ status: 'in_progress' })),
      [`GET ${DETAIL_PATH}/events`]: jsonResponse(200, {
        data: [
          {
            id: 'e1',
            tournamentId: TID,
            type: 'created',
            at: '2026-08-01T10:00:00.000Z',
            actorId: CREATOR_ID,
            payload: {}
          },
          {
            id: 'e2',
            tournamentId: TID,
            type: 'payout_anomaly',
            at: '2026-08-02T10:00:00.000Z',
            actorId: CREATOR_ID,
            payload: {}
          }
        ],
        page: 1,
        limit: 20,
        total: 2
      })
    });

    // Act — si attende un evento, non l'intestazione: quella compare già
    // mentre lo storico sta caricando
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    const prima = await screen.findByText('Torneo creato');
    const section = prima.closest('section');

    // Assert — etichette italiane, mai i valori grezzi
    expect(section).not.toBeNull();
    expect(within(section!).queryByText('created')).toBeNull();

    // …e l'anomalia è un alert, senza niente da premere
    const anomalia = within(section!).getByRole('alert');
    expect(anomalia).toHaveTextContent('Anomalia nel pagamento');
    expect(anomalia).toHaveTextContent(/Se ne occupa l.amministrazione/);
    expect(within(anomalia).queryAllByRole('button')).toHaveLength(0);
  });

  test('un 403 si dice con sobrietà, non come un errore', async () => {
    // Arrange — la pagina lo monta perché i fatti dicono «creatore», ma è il
    // backend a decidere: qui risponde di no
    routeFetch({
      ...base(CREATOR_ID, tournament({ status: 'in_progress' })),
      [`GET ${DETAIL_PATH}/events`]: jsonResponse(403, {
        statusCode: 403,
        error: 'Forbidden',
        message: 'Accesso negato.'
      })
    });

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByText(
        /Lo storico è riservato a chi organizza e a chi arbitra/
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Riprova' })).toBeNull();
  });

  test('su un torneo concluso il montepremi non si legge «0 token»', async () => {
    // Arrange — scoperto sui dati veri: `prizePool` è la proiezione
    // dell'escrow, e a payout avvenuto vale 0. «Montepremi: 0 token» sotto un
    // torneo concluso direbbe che non c'era niente in palio
    routeFetch(
      base(
        OUTSIDER_ID,
        tournament({ status: 'completed', ticketPrice: 10, prizePool: 0 })
      )
    );

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Coppa di Primavera' });

    // Assert
    expect(screen.getByText('Assegnato ai vincitori')).toBeInTheDocument();
    expect(screen.queryByText('0 token')).toBeNull();
  });

  test('chi non organizza né arbitra non vede affatto lo storico', async () => {
    // Arrange
    routeFetch(base(OUTSIDER_ID, tournament({ status: 'in_progress' })));

    // Act
    await mountApp(`/tournaments/${TID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Coppa di Primavera' });

    // Assert — non chiesto affatto: è riservato, e chiederlo per poi
    // nascondere la risposta sarebbe una richiesta sprecata
    expect(
      screen.queryByRole('heading', { name: 'Storico del torneo' })
    ).toBeNull();
    expect(callsTo(`${DETAIL_PATH}/events`)).toHaveLength(0);
  });
});
