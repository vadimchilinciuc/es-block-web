import { screen } from '@testing-library/react';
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
 * Le scritture di FE-M2b sul versante clan: creare un clan, creare una squad.
 *
 * Il permesso di creare una squad non è un ruolo: è un **fatto del dato** —
 * `profile.id === clan.ownerId`. Questi test lo difendono nei due versi, perché
 * un permesso che si vede solo quando c'è non è verificato: è capitato.
 */

const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

const OWNER_ID = 'owner-1';
const CLAN_ID = 'clan-1';
const SQUAD_ID = 'squad-1';

const CLANS_PATH = '/api/public/v1/clans';
const CLAN_SQUADS_PATH = `/api/public/v1/clans/${CLAN_ID}/squads`;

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

const CLAN = {
  id: CLAN_ID,
  name: 'Alpha',
  ownerId: OWNER_ID,
  createdAt: '2026-08-01T10:00:00.000Z',
  updatedAt: '2026-08-01T10:00:00.000Z'
};

const EMPTY_SQUADS = { data: [], page: 1, limit: 10, total: 0 };

const NEW_SQUAD = {
  id: SQUAD_ID,
  clanId: CLAN_ID,
  game: 'lol',
  platform: 'Xbox',
  name: 'Alpha Five',
  leaderId: OWNER_ID,
  members: [{ userId: OWNER_ID, username: 'utente' }],
  pending: [],
  active: true,
  createdAt: '2026-08-01T10:00:00.000Z',
  updatedAt: '2026-08-01T10:00:00.000Z'
};

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', API_BASE);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('creazione di un clan', () => {
  test('il corpo è quello del contratto, e a successo si atterra sul clan creato', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      'POST /api/public/v1/clans': jsonResponse(201, {
        ...CLAN,
        name: 'Alpha',
        tag: 'ALP'
      }),
      [`GET /api/public/v1/clans/${CLAN_ID}`]: jsonResponse(200, {
        ...CLAN,
        tag: 'ALP'
      }),
      [`GET ${CLAN_SQUADS_PATH}`]: jsonResponse(200, EMPTY_SQUADS),
      'GET /api/public/v1/profile': jsonResponse(200, profile(OWNER_ID))
    });

    // Act
    const { router } = await mountApp('/clans/new', {
      refreshToken: OPAQUE_REFRESH
    });
    await user.type(await screen.findByLabelText(/Nome/), 'Alpha');
    await user.type(screen.getByLabelText(/Sigla/), 'ALP');
    await user.click(screen.getByRole('button', { name: 'Crea il clan' }));

    // Assert — si è atterrati sul dettaglio, con l'id che la risposta ha dato
    expect(
      await screen.findByRole('heading', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/clans/${CLAN_ID}`);

    const posted = callsTo(CLANS_PATH).filter((r) => r.method === 'POST');
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({ name: 'Alpha', tag: 'ALP' });
  });

  test('la sigla lasciata vuota non viene mandata come stringa vuota', async () => {
    // Arrange — il contratto vuole `tag` di almeno un carattere: mandarne uno
    // vuoto «per completezza» tornerebbe indietro come 400
    const user = userEvent.setup();
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      'POST /api/public/v1/clans': jsonResponse(201, CLAN),
      [`GET /api/public/v1/clans/${CLAN_ID}`]: jsonResponse(200, CLAN),
      [`GET ${CLAN_SQUADS_PATH}`]: jsonResponse(200, EMPTY_SQUADS),
      'GET /api/public/v1/profile': jsonResponse(200, profile(OWNER_ID))
    });

    // Act
    await mountApp('/clans/new', { refreshToken: OPAQUE_REFRESH });
    await user.type(await screen.findByLabelText(/Nome/), 'Alpha');
    await user.click(screen.getByRole('button', { name: 'Crea il clan' }));

    // Assert
    const posted = callsTo(CLANS_PATH).filter((r) => r.method === 'POST');
    expect(await bodyOf(posted[0]!)).toEqual({ name: 'Alpha' });
  });

  test('il 400 del backend finisce sul campo che lo ha causato', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      'POST /api/public/v1/clans': jsonResponse(400, {
        statusCode: 400,
        error: 'Bad Request',
        message: 'body/name must NOT have fewer than 3 characters',
        details: [{ path: '/name', message: 'deve avere almeno 3 caratteri' }]
      })
    });

    // Act
    await mountApp('/clans/new', { refreshToken: OPAQUE_REFRESH });
    await user.type(await screen.findByLabelText(/Nome/), 'AB');
    await user.click(screen.getByRole('button', { name: 'Crea il clan' }));

    // Assert — sul campo, non in testa
    expect(
      await screen.findByText('deve avere almeno 3 caratteri')
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nome/)).toHaveAttribute(
      'aria-invalid',
      'true'
    );
  });

  test('il link «Crea un clan» c’è con la sessione e non c’è senza', async () => {
    // Arrange — con sessione
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      'GET /api/public/v1/clans': jsonResponse(200, {
        data: [CLAN],
        page: 1,
        limit: 20,
        total: 1
      })
    });

    // Act
    const withSession = await mountApp('/clans', {
      refreshToken: OPAQUE_REFRESH
    });

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Crea un clan' })
    ).toHaveAttribute('href', '/clans/new');
    withSession.queryClient.clear();
  });

  test('da anonimo l’elenco resta pulito: nessun invito a creare', async () => {
    // Arrange — nessun refresh token: la sessione non c'è e non si finge
    routeFetch({
      'GET /api/public/v1/clans': jsonResponse(200, {
        data: [CLAN],
        page: 1,
        limit: 20,
        total: 1
      })
    });

    // Act
    await mountApp('/clans');

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Crea un clan' })
    ).not.toBeInTheDocument();
  });
});

describe('creazione di una squad', () => {
  test('il proprietario la crea con la piattaforma, e atterra sulla squad', async () => {
    // Arrange
    const user = userEvent.setup();
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET /api/public/v1/clans/${CLAN_ID}`]: jsonResponse(200, CLAN),
      [`GET ${CLAN_SQUADS_PATH}`]: jsonResponse(200, EMPTY_SQUADS),
      'GET /api/public/v1/profile': jsonResponse(200, profile(OWNER_ID)),
      [`POST ${CLAN_SQUADS_PATH}`]: jsonResponse(201, NEW_SQUAD),
      [`GET /api/public/v1/squads/${SQUAD_ID}`]: jsonResponse(200, NEW_SQUAD)
    });

    // Act
    const { router } = await mountApp(`/clans/${CLAN_ID}`, {
      refreshToken: OPAQUE_REFRESH
    });
    await user.type(
      await screen.findByLabelText(/Nome della squad/),
      'Alpha Five'
    );
    await user.selectOptions(screen.getByLabelText('Gioco'), 'lol');
    await user.selectOptions(screen.getByLabelText('Piattaforma'), 'Xbox');
    await user.click(screen.getByRole('button', { name: 'Crea la squad' }));

    // Assert — si atterra sul dettaglio squad
    expect(
      await screen.findByRole('heading', { name: 'Alpha Five' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/squads/${SQUAD_ID}`);

    // …e il corpo porta i tre campi obbligatori del contratto
    const posted = callsTo(CLAN_SQUADS_PATH).filter((r) => r.method === 'POST');
    expect(posted).toHaveLength(1);
    expect(await bodyOf(posted[0]!)).toEqual({
      name: 'Alpha Five',
      game: 'lol',
      platform: 'Xbox'
    });
  });

  test('per chi non è il proprietario il form non esiste', async () => {
    // Arrange — stessa pagina, altro utente
    routeFetch({
      'POST /auth/refresh-token': jsonResponse(200, {
        accessToken: OPAQUE_ACCESS
      }),
      [`GET /api/public/v1/clans/${CLAN_ID}`]: jsonResponse(200, CLAN),
      [`GET ${CLAN_SQUADS_PATH}`]: jsonResponse(200, EMPTY_SQUADS),
      'GET /api/public/v1/profile': jsonResponse(200, profile('un-altro'))
    });

    // Act
    await mountApp(`/clans/${CLAN_ID}`, { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Alpha' });

    // Assert — non disabilitato: assente
    expect(
      screen.queryByRole('heading', { name: 'Crea una squad' })
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Nome della squad/)).not.toBeInTheDocument();
  });

  test('da anonimo la sezione non esiste, e /profile non viene nemmeno chiesto', async () => {
    // Arrange — il dettaglio clan è pubblico: chiedere il profilo a chi non ha
    // un token sarebbe un 401 per una domanda di cui si conosce la risposta
    routeFetch({
      [`GET /api/public/v1/clans/${CLAN_ID}`]: jsonResponse(200, CLAN),
      [`GET ${CLAN_SQUADS_PATH}`]: jsonResponse(200, EMPTY_SQUADS)
    });

    // Act
    await mountApp(`/clans/${CLAN_ID}`);
    await screen.findByRole('heading', { name: 'Alpha' });

    // Assert
    expect(
      screen.queryByRole('heading', { name: 'Crea una squad' })
    ).not.toBeInTheDocument();
    expect(callsTo('/api/public/v1/profile')).toHaveLength(0);
  });
});
