import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { API_BASE, fetchMock, jsonResponse, mountApp } from '@/test/harness';

/**
 * Dettaglio di una squad, in sola lettura.
 *
 * Il punto che questi test difendono: inviti e richieste sono **due liste
 * separate**. Hanno mittenti opposti — l'invito parte dalla squad, la richiesta
 * dalla persona — e confonderli in un elenco unico costringerebbe a leggere il
 * tipo riga per riga per capire chi ha chiesto cosa a chi.
 */

const OPAQUE_REFRESH = 'refresh-opaco';
const OPAQUE_ACCESS = 'access-opaco';

const SQUAD = {
  id: 'squad-1',
  clanId: 'clan-1',
  game: 'valorant',
  platform: 'PC',
  name: 'Alpha Five',
  leaderId: 'player-leader',
  members: ['player-leader', 'player-2'],
  pending: [
    {
      playerId: 'player-invitato',
      type: 'invite',
      at: '2026-08-02T09:00:00.000Z'
    },
    {
      playerId: 'player-richiedente',
      type: 'request',
      at: '2026-08-03T09:00:00.000Z'
    }
  ],
  active: true,
  createdAt: '2026-08-01T10:00:00.000Z',
  updatedAt: '2026-08-01T10:00:00.000Z'
};

/** La sezione che sta sotto un'intestazione, per interrogarla da sola. */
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

describe('dettaglio squad', () => {
  test('senza sessione porta al login, ricordando la squad che si voleva vedere', async () => {
    // Arrange — nessun refresh token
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

  test('inviti e richieste stanno in due sezioni distinte', async () => {
    // Arrange — un invito e una richiesta, che non devono mescolarsi
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, SQUAD));

    // Act
    await mountApp('/squads/squad-1', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Alpha Five' })
    ).toBeInTheDocument();

    const inviti = sectionFor('Inviti');
    expect(within(inviti).getByText('player-invitato')).toBeInTheDocument();
    expect(
      within(inviti).queryByText('player-richiedente')
    ).not.toBeInTheDocument();

    const richieste = sectionFor('Richieste');
    expect(
      within(richieste).getByText('player-richiedente')
    ).toBeInTheDocument();
    expect(
      within(richieste).queryByText('player-invitato')
    ).not.toBeInTheDocument();
  });

  test('gioco e piattaforma si vedono, e il clan è un link', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, SQUAD));

    // Act
    await mountApp('/squads/squad-1', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(await screen.findByText('valorant')).toBeInTheDocument();
    expect(screen.getByText('PC')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'clan-1' })).toHaveAttribute(
      'href',
      '/clans/clan-1'
    );
  });

  test('il leader è marcato dentro la formazione, non elencato a parte', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, SQUAD));

    // Act
    await mountApp('/squads/squad-1', { refreshToken: OPAQUE_REFRESH });

    // Assert — `members` include già il leader (`ADR-005` D1)
    await screen.findByRole('heading', { name: 'Alpha Five' });
    const sezione = sectionFor('Formazione');
    expect(within(sezione).getByText('player-leader')).toBeInTheDocument();
    expect(within(sezione).getByText('player-2')).toBeInTheDocument();
    expect(within(sezione).getByText('Leader')).toBeInTheDocument();
  });

  test('nessun bottone di azione: le scritture sono FE-M2b', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, SQUAD));

    // Act
    await mountApp('/squads/squad-1', { refreshToken: OPAQUE_REFRESH });
    await screen.findByRole('heading', { name: 'Alpha Five' });

    // Assert — la pagina è di lettura: nessun controllo che prometta un'azione
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText(/arrivano con FE-M2b/)).toBeInTheDocument();
  });

  test('una squad sciolta lo dichiara', async () => {
    // Arrange
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: OPAQUE_ACCESS }))
      .mockResolvedValueOnce(jsonResponse(200, { ...SQUAD, active: false }));

    // Act
    await mountApp('/squads/squad-1', { refreshToken: OPAQUE_REFRESH });

    // Assert
    expect(await screen.findByText('Sciolta')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /non partecipa più ai tornei/
    );
  });
});
