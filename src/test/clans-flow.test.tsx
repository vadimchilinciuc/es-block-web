import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  API_BASE,
  callsTo,
  fetchMock,
  jsonResponse,
  mountApp
} from '@/test/harness';

/**
 * Lettura dei clan: elenco paginato e dettaglio.
 *
 * Le rotte sono **protette**, e i test lo dicono: `GET /clans` richiede un
 * token (la `security` globale del contratto vale ovunque tranne che sulle tre
 * rotte di auth e sulle due GET dei tornei). Un test che mostrasse la lista a
 * un utente anonimo sarebbe verde solo perché il mock mente.
 */

const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

const CLANS_PATH = '/api/public/v1/clans';
const REFRESH_PATH = '/api/public/v1/auth/refresh-token';

function clan(id: string, name: string, tag?: string) {
  return {
    id,
    name,
    ...(tag === undefined ? {} : { tag }),
    ownerId: 'owner-1',
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z'
  };
}

/** La pagina di clan come la manda il backend: `{ data, page, limit, total }`. */
function clanPage(page: number, total: number, names: string[]) {
  return {
    data: names.map((name, index) => clan(`clan-${page}-${index}`, name)),
    page,
    limit: 20,
    total
  };
}

/** Il `page` con cui è stata chiamata la lista, letto dall'URL della richiesta. */
function pagesRequested(): (string | null)[] {
  return callsTo(CLANS_PATH).map((request) =>
    new URL(request.url).searchParams.get('page')
  );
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

describe('elenco dei clan', () => {
  test('senza sessione si atterra al login, e il backend non viene disturbato', async () => {
    // Arrange — nessun refresh token in localStorage
    // Act
    const { router } = await mountApp('/clans');

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Accedi' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    // La pagina normalizzata viaggia dentro il `redirect`: dopo l'accesso si
    // torna all'elenco, non a `/`, e alla pagina che si stava chiedendo
    expect(router.state.location.search).toEqual({
      redirect: '/clans?page=1'
    });
    // Nessun rinnovo tentato: senza refresh token non c'è niente da rinnovare
    expect(callsTo(REFRESH_PATH)).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('con la sessione la lista si vede', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(
        jsonResponse(200, clanPage(1, 2, ['Alpha', 'Bravo']))
      );

    // Act
    await mountApp('/clans', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bravo' })).toBeInTheDocument();
  });

  test('la lista vuota lo dice, invece di restare bianca', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, clanPage(1, 0, [])));

    // Act
    await mountApp('/clans', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(await screen.findByText(/Nessun clan ancora/)).toBeInTheDocument();
  });
});

describe('paginazione dei clan', () => {
  test('«successiva» chiede page=2, l’indicatore segue, e i bordi si disabilitano', async () => {
    // Arrange — 30 clan su pagine da 20: due pagine esatte
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, clanPage(1, 30, ['Alpha'])))
      .mockResolvedValueOnce(jsonResponse(200, clanPage(2, 30, ['Zulu'])));

    // Act
    await mountApp('/clans', { refreshToken: OPAQUE_REFRESH });
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();

    // Assert — a pagina 1 non si torna indietro
    expect(screen.getByRole('button', { name: 'Precedente' })).toBeDisabled();
    expect(screen.getByText('Pagina 1 di 2')).toBeInTheDocument();

    // Act — si va avanti
    await user.click(screen.getByRole('button', { name: 'Successiva' }));

    // Assert — la richiesta porta page=2, e l'ultima pagina chiude in avanti
    expect(await screen.findByText('Pagina 2 di 2')).toBeInTheDocument();
    expect(pagesRequested()).toEqual(['1', '2']);
    expect(screen.getByRole('button', { name: 'Successiva' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Precedente' })).toBeEnabled();
  });

  test('un ?page=0 scritto a mano non arriva al backend: si chiede page=1', async () => {
    // Arrange — il contratto risponde 400 a `page` fuori intervallo invece di
    // correggerlo: la normalizzazione deve avvenire prima della chiamata
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, clanPage(1, 1, ['Alpha'])));

    // Act
    await mountApp('/clans?page=0', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(pagesRequested()).toEqual(['1']);
  });

  test('oltre l’ultima pagina si offre il rientro, non un errore grezzo', async () => {
    // Arrange — pagina 9 su un totale che ne copre una
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(
        jsonResponse(200, { ...clanPage(9, 3, []), page: 9 })
      );

    // Act
    await mountApp('/clans?page=9', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByText(/l’elenco finisce alla pagina 1/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Torna alla prima pagina' })
    ).toBeInTheDocument();
  });
});

describe('dettaglio di un clan', () => {
  test('mostra i dati del clan', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha', 'ALP')));

    // Act
    await mountApp('/clans/clan-1', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(screen.getByText('ALP')).toBeInTheDocument();
  });

  test('un clan che non esiste lo dice, e non offre di riprovare', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(
        jsonResponse(404, {
          statusCode: 404,
          error: 'Not Found',
          message: 'Clan non trovato.'
        })
      );

    // Act
    await mountApp('/clans/mancante', { refreshToken: OPAQUE_REFRESH });

    // Assert — riprovare un 404 non cambia esito: il bottone non c'è
    expect(
      await screen.findByText(/Questo clan non esiste/)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Riprova' })
      ).not.toBeInTheDocument();
    });
  });
});

describe('sessione non richiesta dove non serve', () => {
  test('la home resta raggiungibile senza sessione e non chiama il backend', async () => {
    // Arrange & Act
    await mountApp('/');

    // Assert — il link ai clan c'è, ma la home non anticipa nessuna chiamata
    expect(
      await screen.findByRole('link', { name: 'Sfoglia i clan' })
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
