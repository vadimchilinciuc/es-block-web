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
 * Le rotte sono **pubbliche** dalla rigenerazione dell'11/08: `GET /clans` e
 * `GET /clans/{clanId}` hanno `security: []`, e le pagine sono uscite da
 * `_auth/`. Questi test montano quindi senza sessione, ed è il motivo per cui
 * ora sono onesti: prima asserivano il contrario — la lista dietro il login —
 * e sarebbero rimasti verdi anche con la rotta aperta, perché a mentire era il
 * mock, non il codice.
 *
 * Il confine sta nel `describe` in fondo: il dettaglio di una **squad** resta
 * protetto, perché lì ci sono persone.
 */

const CLANS_PATH = '/api/public/v1/clans';
// Il suffisso, non il percorso intero: `callsTo` confronta la coda dell'URL, e
// così il controllo vale per qualunque `clanId` — anche per quello inesistente
const CLAN_SQUADS_PATH = '/squads';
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

/**
 * Una squad come la dà `GET /clans/{clanId}/squads`: `SquadSummary`, che
 * **non** ha `members`, `pending` né `leaderId`. La vetrina dice quante
 * persone, non quali — e il mock non deve poter dire di più della rotta vera.
 */
function squad(id: string, name: string, membersCount: number) {
  return { id, name, game: 'valorant', platform: 'PC', membersCount };
}

function squadPage(
  data: ReturnType<typeof squad>[],
  total: number = data.length
) {
  return { data, page: 1, limit: 10, total };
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
  test('senza sessione la lista si vede, e nessun rinnovo viene tentato', async () => {
    // Arrange — nessun refresh token: si arriva da un link condiviso
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, clanPage(1, 2, ['Alpha', 'Bravo']))
    );

    // Act
    const { router } = await mountApp('/clans');

    // Assert — si resta sui clan, non si finisce al login
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bravo' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clans');
    // Nessun gate da attraversare, quindi nessuna sessione da verificare: una
    // pagina pubblica che tenta un rinnovo sta chiedendo un permesso che non
    // le serve
    expect(callsTo(REFRESH_PATH)).toHaveLength(0);
    expect(callsTo(CLANS_PATH)).toHaveLength(1);
  });

  test('la lista vuota lo dice, invece di restare bianca', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(jsonResponse(200, clanPage(1, 0, [])));

    // Act
    await mountApp('/clans');

    // Assert
    expect(await screen.findByText(/Nessun clan ancora/)).toBeInTheDocument();
  });
});

describe('paginazione dei clan', () => {
  test('«successiva» chiede page=2, l’indicatore segue, e i bordi si disabilitano', async () => {
    // Arrange — 30 clan su pagine da 20: due pagine esatte
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clanPage(1, 30, ['Alpha'])))
      .mockResolvedValueOnce(jsonResponse(200, clanPage(2, 30, ['Zulu'])));

    // Act
    await mountApp('/clans');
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
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, clanPage(1, 1, ['Alpha']))
    );

    // Act
    await mountApp('/clans?page=0');

    // Assert
    expect(
      await screen.findByRole('link', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(pagesRequested()).toEqual(['1']);
  });

  test('oltre l’ultima pagina si offre il rientro, non un errore grezzo', async () => {
    // Arrange — pagina 9 su un totale che ne copre una
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ...clanPage(9, 3, []), page: 9 })
    );

    // Act
    await mountApp('/clans?page=9');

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
  test('senza sessione si vede, con le sue squad', async () => {
    // Arrange — pubblico anche il dettaglio: è il link che si condivide
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha', 'ALP')))
      .mockResolvedValueOnce(
        jsonResponse(200, squadPage([squad('squad-1', 'Alpha Five', 3)]))
      );

    // Act
    const { router } = await mountApp('/clans/clan-1');

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Alpha' })
    ).toBeInTheDocument();
    expect(screen.getByText('ALP')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/clans/clan-1');
    expect(callsTo(REFRESH_PATH)).toHaveLength(0);
  });

  test('un clan che non esiste lo dice, e non offre di riprovare', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, {
        statusCode: 404,
        error: 'Not Found',
        message: 'Clan non trovato.'
      })
    );

    // Act
    await mountApp('/clans/mancante');

    // Assert — riprovare un 404 non cambia esito: il bottone non c'è
    expect(
      await screen.findByText(/Questo clan non esiste/)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Riprova' })
      ).not.toBeInTheDocument();
    });
    // La sezione squad non è nemmeno stata chiesta: non c'è un clan a cui
    // appartengano
    expect(callsTo(CLAN_SQUADS_PATH)).toHaveLength(0);
  });
});

/**
 * La sezione che chiude il primo dei tre buchi di FE-M2a: fino all'11/08 le
 * squad di un clan non erano ottenibili, e il dettaglio le taceva.
 */
describe('le squad di un clan', () => {
  test('ogni squad mostra gioco, piattaforma e quante persone, e linka al dettaglio', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha')))
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          squadPage([
            squad('squad-1', 'Alpha Five', 3),
            squad('squad-2', 'Alpha Solo', 1)
          ])
        )
      );

    // Act
    await mountApp('/clans/clan-1');

    // Assert — il link porta al dettaglio squad, che resta protetto
    const riga = await screen.findByRole('link', { name: /Alpha Five/ });
    expect(riga).toHaveAttribute('href', '/squads/squad-1');
    expect(riga).toHaveTextContent('valorant');
    expect(riga).toHaveTextContent('PC');
    expect(riga).toHaveTextContent('3 membri');

    // «1 membro», non «1 membri»
    expect(screen.getByRole('link', { name: /Alpha Solo/ })).toHaveTextContent(
      '1 membro'
    );
  });

  test('un clan senza squad lo dice', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha')))
      .mockResolvedValueOnce(jsonResponse(200, squadPage([])));

    // Act
    await mountApp('/clans/clan-1');

    // Assert
    expect(
      await screen.findByText('Nessuna squad ancora.')
    ).toBeInTheDocument();
  });

  test('se la sezione squad fallisce, il clan resta a schermo', async () => {
    // Arrange — un 500 sulla sezione non deve portarsi via la pagina
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha')))
      .mockResolvedValueOnce(
        jsonResponse(500, {
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Errore interno.'
        })
      );

    // Act
    await mountApp('/clans/clan-1');

    // Assert — si aspetta l'errore della sezione, non il clan: il clan arriva
    // per primo, e asserirlo per primo direbbe solo che la sezione non ha
    // ancora finito di caricare
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Errore interno/
    );
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Riprova' })).toBeInTheDocument();
  });

  test('la paginazione compare solo quando c’è più di una pagina', async () => {
    // Arrange — tre squad su pagine da dieci: una pagina sola
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, clan('clan-1', 'Alpha')))
      .mockResolvedValueOnce(
        jsonResponse(200, squadPage([squad('squad-1', 'Alpha Five', 3)], 3))
      );

    // Act
    await mountApp('/clans/clan-1');
    await screen.findByRole('link', { name: /Alpha Five/ });

    // Assert — nessun controllo di navigazione sotto una lista che non scorre
    expect(
      screen.queryByRole('navigation', {
        name: 'Paginazione delle squad del clan'
      })
    ).not.toBeInTheDocument();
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

  test('il dettaglio di una squad resta invece dietro il login', async () => {
    // Arrange — controprova del confine: aprire i clan non ha aperto tutto.
    // `members` e `pending` sono persone, e restano protetti
    // Act
    const { router } = await mountApp('/squads/squad-1');

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Accedi' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toEqual({
      redirect: '/squads/squad-1'
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
