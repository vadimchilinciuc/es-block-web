import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  API_BASE,
  callsTo,
  fetchMock,
  jsonResponse,
  mountApp,
  routeFetch
} from '@/test/harness';

/**
 * Elenco e dettaglio dei tornei — **pubblici**, e i test montano senza
 * sessione perché è così che si arriva su queste pagine: da un link.
 *
 * Il punto che difendono più degli altri: **i filtri stanno nell'indirizzo**.
 * `/tournaments?status=registration&game=valorant` è il link che si condivide,
 * e deve produrre la richiesta giusta e sopravvivere al ricaricamento.
 */

const TOURNAMENTS_PATH = '/api/public/v1/tournaments';
const REFRESH_PATH = '/api/public/v1/auth/refresh-token';
const TOURNAMENT_ID = 'torneo-1';

function tournament(overrides: Record<string, unknown> = {}) {
  return {
    id: TOURNAMENT_ID,
    name: 'Coppa di Primavera',
    game: 'valorant',
    allowedPlatforms: ['PC'],
    creatorId: 'creator-1',
    refereeIds: [],
    status: 'registration',
    maxParticipants: 16,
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

function page(data: unknown[], total: number = data.length) {
  return { data, page: 1, limit: 20, total };
}

/** I parametri con cui è stata chiamata la lista, letti dall'URL. */
function queryParams(): URLSearchParams[] {
  return callsTo(TOURNAMENTS_PATH)
    .filter((request) => request.method === 'GET')
    .map((request) => new URL(request.url).searchParams);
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

describe('elenco dei tornei', () => {
  test('senza sessione si vede, e nessun rinnovo viene tentato', async () => {
    // Arrange — si arriva da un link condiviso, senza account
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(
        200,
        page([tournament({ name: 'Coppa di Primavera' })])
      )
    });

    // Act
    const { router } = await mountApp('/tournaments');

    // Assert
    expect(
      await screen.findByRole('link', { name: /Coppa di Primavera/ })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/tournaments');
    expect(callsTo(REFRESH_PATH)).toHaveLength(0);
  });

  test('un torneo gratuito si legge «Gratuito», e lo stato è in italiano', async () => {
    // Arrange — `ticketPrice: 0` non è un prezzo che vale zero: è gratis
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([tournament()]))
    });

    // Act
    await mountApp('/tournaments');
    const riga = await screen.findByRole('link', {
      name: /Coppa di Primavera/
    });

    // Assert
    expect(riga).toHaveTextContent('Iscrizione: Gratuito');
    expect(riga).toHaveTextContent('Iscrizioni aperte');
    // Il valore grezzo del contratto non compare mai a schermo
    expect(riga).not.toHaveTextContent('registration');
  });

  test('un prezzo diverso da zero si legge in token', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(
        200,
        page([tournament({ ticketPrice: 50 })])
      )
    });

    // Act
    await mountApp('/tournaments');

    // Assert
    expect(await screen.findByText(/Iscrizione: 50 token/)).toBeInTheDocument();
  });
});

describe('filtri nell’indirizzo', () => {
  test('il link condiviso arriva al backend come parametro', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([tournament()]))
    });

    // Act — l'indirizzo che si incolla in chat
    await mountApp('/tournaments?status=registration&game=valorant');
    await screen.findByRole('link', { name: /Coppa di Primavera/ });

    // Assert
    const params = queryParams();
    expect(params).toHaveLength(1);
    expect(params[0]?.get('status')).toBe('registration');
    expect(params[0]?.get('game')).toBe('valorant');
  });

  test('un valore che il contratto non conosce non arriva al backend', async () => {
    // Arrange — `?status=pippo` è un indirizzo storpiato: deve dare l'elenco
    // completo, non un 400 a schermo.
    //
    // Nota su come si comporta il router, verificata: TanStack **conserva** i
    // parametri sconosciuti nella search, non li sostituisce con ciò che
    // `validateSearch` restituisce. Restano quindi nell'indirizzo — e va bene,
    // riscrivere l'URL di chi arriva sarebbe peggio — ma non devono superare
    // il confine verso l'API.
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([tournament()]))
    });

    // Act
    await mountApp('/tournaments?status=pippo&game=scacchi');
    await screen.findByRole('link', { name: /Coppa di Primavera/ });

    // Assert
    const params = queryParams();
    expect(params[0]?.has('status')).toBe(false);
    expect(params[0]?.has('game')).toBe(false);
    // …e i filtri a schermo restano su «tutti», non su un valore inventato
    expect(screen.getByLabelText('Stato')).toHaveValue('any');
    expect(screen.getByLabelText('Gioco')).toHaveValue('any');
  });

  test('cambiare filtro riporta a pagina 1 e chiede il gioco scelto', async () => {
    // Arrange — si parte da pagina 3, senza filtri
    const user = userEvent.setup();
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([tournament()], 100))
    });

    // Act
    const { router } = await mountApp('/tournaments?page=3');
    await screen.findByRole('link', { name: /Coppa di Primavera/ });
    await user.selectOptions(screen.getByLabelText('Gioco'), 'valorant');

    // Assert — restare a pagina 3 dopo aver ristretto la ricerca porterebbe
    // quasi sempre oltre la fine dei risultati
    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        page: 1,
        game: 'valorant'
      });
    });

    const last = queryParams().at(-1);
    expect(last?.get('page')).toBe('1');
    expect(last?.get('game')).toBe('valorant');
  });

  test('«tutti» toglie il filtro dall’indirizzo invece di mandarlo vuoto', async () => {
    // Arrange — un `status=` vuoto sarebbe un 400, non «tutti»
    const user = userEvent.setup();
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([tournament()]))
    });

    // Act
    const { router } = await mountApp('/tournaments?status=registration');
    await screen.findByRole('link', { name: /Coppa di Primavera/ });
    await user.selectOptions(screen.getByLabelText('Stato'), 'any');

    // Assert
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ page: 1 });
    });
    expect(queryParams().at(-1)?.has('status')).toBe(false);
  });

  test('il vuoto con un filtro attivo si distingue dal vuoto assoluto', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([], 0))
    });

    // Act
    await mountApp('/tournaments?game=valorant');

    // Assert — «nessun torneo Valorant», non «nessun torneo ancora»
    expect(
      await screen.findByText(/Nessun torneo Valorant al momento/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Nessun torneo ancora/)).toBeNull();
  });

  test('senza filtri il vuoto dice che non ne esiste nessuno', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}`]: jsonResponse(200, page([], 0))
    });

    // Act
    await mountApp('/tournaments');

    // Assert
    expect(await screen.findByText(/Nessun torneo ancora/)).toBeInTheDocument();
  });
});

describe('dettaglio di un torneo', () => {
  test('in iscrizione: niente tabellone, ma il conteggio degli iscritti', async () => {
    // Arrange — due squad su sedici posti, torneo non ancora avviato
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/${TOURNAMENT_ID}`]: jsonResponse(
        200,
        tournament({
          participants: [
            {
              squadId: 'aaaaaaaaaaaaaaaaaaaa1111',
              registeredAt: '2026-08-02T10:00:00.000Z'
            },
            {
              squadId: 'bbbbbbbbbbbbbbbbbbbb2222',
              registeredAt: '2026-08-03T10:00:00.000Z'
            }
          ]
        })
      )
    });

    // Act
    await mountApp(`/tournaments/${TOURNAMENT_ID}`);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Squad iscritte (2/16)' })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Il tabellone apparirà all.+avvio del torneo/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Tabellone' })).toBeNull();
  });

  test('lo schema dei premi si legge a parole, non come enum', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/${TOURNAMENT_ID}`]: jsonResponse(
        200,
        tournament({
          prizeScheme: 'split_70_30',
          ticketPrice: 10,
          prizePool: 80
        })
      )
    });

    // Act
    await mountApp(`/tournaments/${TOURNAMENT_ID}`);

    // Assert
    expect(
      await screen.findByText('70/30 tra primo e secondo')
    ).toBeInTheDocument();
    expect(screen.queryByText('split_70_30')).toBeNull();
  });

  test('in corso: il tabellone c’è', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/${TOURNAMENT_ID}`]: jsonResponse(
        200,
        tournament({
          status: 'in_progress',
          bracket: [
            {
              round: 1,
              matchIndex: 0,
              squadA: 'aaaaaaaaaaaaaaaaaaaa1111',
              squadB: 'bbbbbbbbbbbbbbbbbbbb2222',
              status: 'ready'
            }
          ]
        })
      )
    });

    // Act
    await mountApp(`/tournaments/${TOURNAMENT_ID}`);

    // Assert
    expect(
      await screen.findByRole('list', { name: 'Tabellone' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Finale' })).toBeInTheDocument();
  });

  test('nessuna azione: le scritture sono FE-M3b', async () => {
    // Arrange — un torneo in iscrizione è il posto dove un bottone «iscriviti»
    // sarebbe più tentante: qui non c'è, e non è dimenticanza
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/${TOURNAMENT_ID}`]: jsonResponse(
        200,
        tournament()
      )
    });

    // Act
    await mountApp(`/tournaments/${TOURNAMENT_ID}`);
    await screen.findByRole('heading', { name: 'Coppa di Primavera' });

    // Assert
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  test('un torneo che non esiste lo dice, e non offre di riprovare', async () => {
    // Arrange
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/mancante`]: jsonResponse(404, {
        statusCode: 404,
        error: 'Not Found',
        message: 'Torneo non trovato.'
      })
    });

    // Act
    await mountApp('/tournaments/mancante');

    // Assert — riprovare un 404 non cambia esito
    expect(
      await screen.findByText('Questo torneo non esiste.')
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Riprova' })).toBeNull();
    });
  });

  test('un id malformato è un’altra cosa da un torneo inesistente', async () => {
    // Arrange — il backend li distingue di proposito, e la pagina pure
    routeFetch({
      [`GET ${TOURNAMENTS_PATH}/storto`]: jsonResponse(400, {
        statusCode: 400,
        error: 'Bad Request',
        message: 'params/tournamentId must match pattern',
        details: [{ path: '/tournamentId', message: 'non valido' }]
      })
    });

    // Act
    await mountApp('/tournaments/storto');

    // Assert
    expect(
      await screen.findByText(/L’indirizzo di questo torneo non è valido/)
    ).toBeInTheDocument();
  });
});

describe('la home porta ai tornei', () => {
  test('il link c’è, accanto a quello dei clan, e non chiama il backend', async () => {
    // Arrange & Act
    await mountApp('/');

    // Assert
    const tornei = await screen.findByRole('link', {
      name: 'Guarda i tornei'
    });
    expect(tornei).toHaveAttribute('href', '/tournaments?page=1');
    expect(
      within(document.body).getByRole('link', { name: 'Sfoglia i clan' })
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
