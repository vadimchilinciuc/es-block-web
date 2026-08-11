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
 * Le azioni di membership — FE-M2b.
 *
 * Due cose che questi test difendono più delle altre:
 *
 * 1. **Le mutation sono pessimistiche.** Niente compare a schermo prima della
 *    risposta del backend. Un aggiornamento ottimistico dovrebbe indovinare
 *    l'esito di regole che il client non conosce (cooldown, una-squad-per-gioco)
 *    e mostrerebbe per un istante uno stato che sta per essere rifiutato.
 * 2. **Il rifiuto è azionabile.** Il `409` di cooldown porta la data di sblocco
 *    nei `details`, e a schermo si legge *quando* si potrà riprovare — non
 *    l'ISO grezzo, e non un «operazione non riuscita».
 */

const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

const SQUAD_ID = 'squad-1';
const LEADER_ID = '6a7a80404ea87bb91d30b051';
const MEMBER_ID = '6a7a80414ea87bb91d30b059';
const OUTSIDER_ID = '6a7a80424ea87bb91d30b099';
const INVITED_ID = '6a7a80424ea87bb91d30b0aa';

const SQUAD_PATH = `/api/public/v1/squads/${SQUAD_ID}`;
const REFRESH_PATH = '/auth/refresh-token';

function profile(id: string) {
  return {
    id,
    username: `utente-${id.slice(-4)}`,
    email: 'utente@example.com',
    roles: ['Player'],
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z'
  };
}

function squad(overrides: Record<string, unknown> = {}) {
  return {
    id: SQUAD_ID,
    clanId: 'clan-1',
    game: 'valorant',
    platform: 'PC',
    name: 'Alpha Five',
    leaderId: LEADER_ID,
    members: [
      { userId: LEADER_ID, username: 'Zoro' },
      { userId: MEMBER_ID, username: 'Nami' }
    ],
    pending: [],
    active: true,
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
    ...overrides
  };
}

/**
 * Il `409` del lock anti-mercenari **com'è davvero**, copiato dalla risposta di
 * `:3001` durante la verifica di FE-M2b. Due dettagli che un mock inventato
 * avrebbe sbagliato, e che cambiano il comportamento giusto:
 *
 * - il `message` del backend contiene la data in **ISO**, che a schermo non si
 *   deve leggere;
 * - il `detail` **nomina un campo** (`/playerId`), quindi senza precauzioni
 *   finirebbe sotto la casella dell'invito invece che in testa, e la data
 *   andrebbe persa.
 */
function cooldownConflict(until: string) {
  return jsonResponse(409, {
    statusCode: 409,
    error: 'Conflict',
    message: `Cooldown attivo: il rientro sarà possibile dal ${until}.`,
    details: [
      {
        path: '/playerId',
        message: 'Cooldown di 14 giorni ancora attivo per questo gioco.',
        cooldownUntil: until
      }
    ]
  });
}

function sectionFor(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const section = heading.closest('section');
  if (section === null) throw new Error(`Sezione «${name}» senza contenitore`);
  return section;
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

describe('il leader invita', () => {
  test('il POST parte con il playerId incollato, e nulla compare prima della risposta', async () => {
    // Arrange — la seconda lettura della squad porta l'invito, la prima no:
    // è così che si distingue «aggiornato dal refetch» da «indovinato prima»
    const user = userEvent.setup();
    let invited = false;
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: () =>
        jsonResponse(
          200,
          invited
            ? squad({
                pending: [
                  {
                    userId: INVITED_ID,
                    username: 'Usopp',
                    type: 'invite',
                    at: '2026-08-04T09:00:00.000Z'
                  }
                ]
              })
            : squad()
        ),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID)),
      [`POST ${SQUAD_PATH}/invite`]: () => {
        invited = true;
        return jsonResponse(200, squad());
      }
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    const field = await screen.findByLabelText(/Identificativo del giocatore/);
    await user.type(field, INVITED_ID);

    // Assert — prima del click non è partito niente, e non c'è nessun invito
    expect(callsTo(`${SQUAD_PATH}/invite`)).toHaveLength(0);
    expect(
      within(sectionFor('Inviti')).getByText(/Nessun invito/)
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Invita' }));

    // Assert — il corpo è quello del contratto
    const posted = callsTo(`${SQUAD_PATH}/invite`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ playerId: INVITED_ID });

    // …e l'invito si vede solo ora, cioè dopo il refetch che l'invalidazione
    // ha innescato: la UI non lo aveva anticipato
    expect(await screen.findByText('Usopp')).toBeInTheDocument();
  });

  test('se l’invitato è in cooldown vince la data, non il detail sul campo', async () => {
    // Arrange — il 409 vero nomina `/playerId`: senza precauzioni il messaggio
    // generico del detail finirebbe sotto la casella e la data sparirebbe
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID)),
      [`POST ${SQUAD_PATH}/invite`]: cooldownConflict(
        '2026-08-25T05:22:46.775Z'
      )
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo del giocatore/),
      OUTSIDER_ID
    );
    await user.click(screen.getByRole('button', { name: 'Invita' }));

    // Assert — la data in testa alla sezione…
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Potrai entrare di nuovo dal 25 agosto 2026.'
    );
    // …e il campo non è marcato invalido: non è l'id a essere sbagliato
    expect(
      screen.getByLabelText(/Identificativo del giocatore/)
    ).toHaveAttribute('aria-invalid', 'false');
    expect(alert).not.toHaveTextContent('2026-08-25T05:22:46.775Z');
  });

  test('un 400 con detail senza path non fa danni: il messaggio va in testa', async () => {
    // Arrange — nel contratto `path` è opzionale, e una voce che non nomina
    // un campo non può attaccarsi a un campo
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID)),
      [`POST ${SQUAD_PATH}/invite`]: jsonResponse(400, {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Identificativo non valido.',
        details: [{ message: 'non è un ObjectId' }]
      })
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.type(
      await screen.findByLabelText(/Identificativo del giocatore/),
      'non-un-id'
    );
    await user.click(screen.getByRole('button', { name: 'Invita' }));

    // Assert — in testa alla sezione, e il campo non è marcato invalido
    expect(
      await screen.findByText('Identificativo non valido.')
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Identificativo del giocatore/)
    ).toHaveAttribute('aria-invalid', 'false');
  });
});

describe('chi è fuori chiede di entrare', () => {
  test('il 409 di cooldown si legge come una data, non come un ISO', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(OUTSIDER_ID)),
      [`POST ${SQUAD_PATH}/request`]: cooldownConflict(
        '2026-08-25T10:00:00.000Z'
      )
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(
      await screen.findByRole('button', { name: 'Chiedi di entrare' })
    );

    // Assert — la data in chiaro, accanto all'azione
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Potrai entrare di nuovo dal 25 agosto 2026.'
    );
    expect(alert).not.toHaveTextContent('2026-08-25T10:00:00.000Z');
    // Il messaggio grezzo del backend non si vede: la data lo sostituisce
    expect(
      screen.queryByText(/Rientro non ancora possibile/)
    ).not.toBeInTheDocument();
  });

  test('il comando c’è anche per chi potrebbe essere in cooldown: decide il backend', async () => {
    // Arrange — il client non sa nulla del lock, e non finge di saperlo
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(OUTSIDER_ID))
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });

    // Assert — nessuna azione da membro, e nessun invito da rispondere
    expect(
      await screen.findByRole('button', { name: 'Chiedi di entrare' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lascia la squad' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Accetta' })
    ).not.toBeInTheDocument();
  });
});

describe('rispondere a una voce in sospeso', () => {
  test('l’invitato accetta il proprio invito, e la squad viene riletta', async () => {
    // Arrange
    const user = userEvent.setup();
    let accepted = false;
    const withInvite = squad({
      pending: [
        {
          userId: INVITED_ID,
          username: 'Usopp',
          type: 'invite',
          at: '2026-08-04T09:00:00.000Z'
        }
      ]
    });
    const afterAccept = squad({
      members: [
        { userId: LEADER_ID, username: 'Zoro' },
        { userId: MEMBER_ID, username: 'Nami' },
        { userId: INVITED_ID, username: 'Usopp' }
      ]
    });

    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: () =>
        jsonResponse(200, accepted ? afterAccept : withInvite),
      'GET /api/public/v1/profile': jsonResponse(200, profile(INVITED_ID)),
      [`POST ${SQUAD_PATH}/respond`]: () => {
        accepted = true;
        return jsonResponse(200, afterAccept);
      }
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(await screen.findByRole('button', { name: 'Accetta' }));

    // Assert — il corpo dice accetta, e nomina chi
    const posted = callsTo(`${SQUAD_PATH}/respond`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({
      accept: true,
      playerId: INVITED_ID
    });

    // …e il refetch è partito: due letture della squad, la seconda dopo
    // l'invalidazione di `squadKeys.detail`
    await waitFor(() => {
      expect(
        callsTo(SQUAD_PATH).filter((r) => r.method === 'GET').length
      ).toBeGreaterThanOrEqual(2);
    });
    expect(
      within(sectionFor('Formazione')).getByText('Usopp')
    ).toBeInTheDocument();
  });

  test('il leader risponde alle richieste, l’invitato no agli inviti altrui', async () => {
    // Arrange — una richiesta e un invito insieme: il leader deve poter
    // rispondere alla prima e non al secondo
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(
        200,
        squad({
          pending: [
            {
              userId: OUTSIDER_ID,
              username: 'Franky',
              type: 'request',
              at: '2026-08-04T09:00:00.000Z'
            },
            {
              userId: INVITED_ID,
              username: 'Usopp',
              type: 'invite',
              at: '2026-08-04T09:00:00.000Z'
            }
          ]
        })
      ),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID))
    });

    // Act — si attende un comando, non l'intestazione: la squad arriva prima
    // del profilo, e chi può fare cosa si sa solo quando è arrivato anche
    // quello
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('button', { name: 'Accetta' });

    // Assert — i comandi stanno nella sezione delle richieste, non in quella
    // degli inviti: un invito lo accetta l'invitato, non chi lo ha mandato
    expect(
      within(sectionFor('Richieste')).getByRole('button', { name: 'Accetta' })
    ).toBeInTheDocument();
    expect(
      within(sectionFor('Inviti')).queryByRole('button', { name: 'Accetta' })
    ).not.toBeInTheDocument();
  });
});

describe('azioni distruttive: due passi', () => {
  test('lasciare la squad: il primo click chiede, il secondo esegue', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(MEMBER_ID)),
      [`POST ${SQUAD_PATH}/leave`]: jsonResponse(200, squad())
    });

    // Act — primo click
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(
      await screen.findByRole('button', { name: 'Lascia la squad' })
    );

    // Assert — chiede, e non ha ancora fatto niente
    expect(
      screen.getByText('Confermi di voler lasciare la squad?')
    ).toBeInTheDocument();
    expect(callsTo(`${SQUAD_PATH}/leave`)).toHaveLength(0);

    // Act — secondo click
    await user.click(screen.getByRole('button', { name: 'Sì, esci' }));

    // Assert
    expect(callsTo(`${SQUAD_PATH}/leave`)).toHaveLength(1);
  });

  test('«Annulla» chiude la domanda senza eseguire', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(MEMBER_ID)),
      [`POST ${SQUAD_PATH}/leave`]: jsonResponse(200, squad())
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(
      await screen.findByRole('button', { name: 'Lascia la squad' })
    );
    await user.click(screen.getByRole('button', { name: 'Annulla' }));

    // Assert — si torna al comando in riposo, e niente è partito
    expect(
      screen.queryByText('Confermi di voler lasciare la squad?')
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lascia la squad' })
    ).toBeInTheDocument();
    expect(callsTo(`${SQUAD_PATH}/leave`)).toHaveLength(0);
  });

  test('aprire un’altra conferma chiude la prima: mai due domande aperte', async () => {
    // Arrange — il leader ha sia l'espulsione sia il passaggio di leadership
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID))
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(await screen.findByRole('button', { name: 'Espelli' }));
    expect(screen.getByText(/Espellere Nami\?/)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Passa la leadership' })
    );

    // Assert — la domanda sull'espulsione è sparita
    expect(screen.queryByText(/Espellere Nami\?/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Passare la leadership a Nami\?/)
    ).toBeInTheDocument();
  });

  test('espellere: conferma, poi il POST con il playerId del membro', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: jsonResponse(200, squad()),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID)),
      [`POST ${SQUAD_PATH}/kick`]: jsonResponse(200, squad())
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await user.click(await screen.findByRole('button', { name: 'Espelli' }));
    expect(callsTo(`${SQUAD_PATH}/kick`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Sì, espelli' }));

    // Assert
    const posted = callsTo(`${SQUAD_PATH}/kick`);
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ playerId: MEMBER_ID });
  });

  test('trasferire la leadership: dopo il refetch il Leader mostrato è un altro', async () => {
    // Arrange
    const user = userEvent.setup();
    let transferred = false;
    routeFetch({
      [`POST ${REFRESH_PATH}`]: jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET ${SQUAD_PATH}`]: () =>
        jsonResponse(
          200,
          transferred ? squad({ leaderId: MEMBER_ID }) : squad()
        ),
      'GET /api/public/v1/profile': jsonResponse(200, profile(LEADER_ID)),
      [`POST ${SQUAD_PATH}/transfer-leadership`]: () => {
        transferred = true;
        return jsonResponse(200, squad({ leaderId: MEMBER_ID }));
      }
    });

    // Act
    await mountApp(`/squads/${SQUAD_ID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('button', { name: 'Passa la leadership' });

    // Il badge «Leader» è sulla riga di Zoro, prima
    const formazione = sectionFor('Formazione');
    const righe = within(formazione).getAllByRole('listitem');
    expect(righe[0]).toHaveTextContent('Zoro');
    expect(righe[0]).toHaveTextContent('Leader');

    await user.click(
      screen.getByRole('button', { name: 'Passa la leadership' })
    );
    await user.click(
      screen.getByRole('button', { name: 'Sì, passa la leadership' })
    );

    // Assert — il corpo, e poi il badge che si è spostato
    const posted = callsTo(`${SQUAD_PATH}/transfer-leadership`);
    expect(await bodyOf(posted[0]!)).toEqual({ newLeaderId: MEMBER_ID });

    await waitFor(() => {
      const aggiornate = within(sectionFor('Formazione')).getAllByRole(
        'listitem'
      );
      expect(aggiornate[1]).toHaveTextContent('Leader');
    });
    expect(
      within(sectionFor('Formazione')).getAllByRole('listitem')[0]
    ).not.toHaveTextContent('Leader');
  });
});
