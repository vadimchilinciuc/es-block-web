import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  API_BASE,
  fetchMock,
  jsonResponse,
  mountApp,
  noContentResponse
} from '@/test/harness';

/**
 * Il profilo a sessione aperta: salvataggio in conflitto e cancellazione
 * dell'account. Si entra con un refresh token in storage, come farebbe una PWA
 * appena riaperta: il gate rinnova in silenzio e la pagina si apre.
 */

const OPAQUE_REFRESH = 'refresh-opaco';

const PROFILE = {
  id: 'profilo-1',
  username: 'giocatore',
  email: 'giocatore@example.com',
  roles: ['Player', 'Referee'],
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z'
};

/** Rinnovo silenzioso del gate, poi il `GET /profile` della pagina. */
function queueOpenProfile() {
  fetchMock
    .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'access-opaco' }))
    .mockResolvedValueOnce(jsonResponse(200, PROFILE));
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

describe('profilo', () => {
  test('il 409 del salvataggio finisce sul campo email, non in testa al form', async () => {
    // Arrange
    queueOpenProfile();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(409, {
        statusCode: 409,
        error: 'Conflict',
        message: 'Email già in uso'
      })
    );
    await mountApp('/profile', { refreshToken: OPAQUE_REFRESH });

    // Act
    const user = userEvent.setup();
    const email = await screen.findByRole('textbox', { name: /Email/ });
    await user.clear(email);
    await user.type(email, 'presa@example.com');
    await user.click(screen.getByRole('button', { name: 'Salva' }));

    // Assert — il conflitto riguarda un dato preciso, e si mostra lì
    await waitFor(() => {
      expect(email).toHaveAttribute('aria-invalid', 'true');
    });
    expect(email).toHaveAccessibleDescription(/Email già in uso/);
  });

  test('la cancellazione chiede conferma, poi chiude la sessione e svuota la cache', async () => {
    // Arrange
    queueOpenProfile();
    fetchMock.mockResolvedValueOnce(noContentResponse());
    const { queryClient, auth, router } = await mountApp('/profile', {
      refreshToken: OPAQUE_REFRESH
    });

    // Il profilo è in cache: è proprio quello che non deve sopravvivere
    await screen.findByRole('textbox', { name: /Email/ });
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    // Act — due passi: il primo bottone non cancella niente
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Elimina account' }));
    expect(
      screen.getByText(/Confermi l'eliminazione definitiva/)
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sì, elimina' }));

    // Assert — sessione chiusa, cache vuota, e fuori dall'area protetta
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(localStorage.getItem(auth.REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(auth.getSessionState()).toBe('unauthenticated');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  test('uscendo dalla sessione la cache non sopravvive', async () => {
    // Arrange
    queueOpenProfile();
    const { queryClient, auth } = await mountApp('/profile', {
      refreshToken: OPAQUE_REFRESH
    });
    await screen.findByRole('textbox', { name: /Email/ });

    // Act
    await userEvent.setup().click(screen.getByRole('button', { name: 'Esci' }));

    // Assert
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    });
    expect(localStorage.getItem(auth.REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
