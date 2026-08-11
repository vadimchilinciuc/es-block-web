import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { PROFILE_QUERY_KEY } from '@/features/profile/queries';
import { API_BASE, fetchMock, jsonResponse, mountApp } from '@/test/harness';

/**
 * Il logout che l'utente non ha chiesto: l'access token scade, il rinnovo
 * risponde `401`, e la sessione si chiude mentre la pagina è aperta.
 *
 * È il percorso che FE-M1b non copriva: lì lo svuotamento della cache viveva
 * solo nell'hook di uscita volontaria, quindi il profilo di chi era stato
 * buttato fuori restava in memoria.
 */

const OPAQUE_REFRESH = 'refresh-opaco';

const PROFILE = {
  id: 'profilo-1',
  username: 'giocatore',
  email: 'giocatore@example.com',
  roles: ['Player'],
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z'
};

function unauthorized() {
  return jsonResponse(401, {
    statusCode: 401,
    error: 'Unauthorized',
    message: 'Non autorizzato.'
  });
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

describe('logout forzato dal middleware', () => {
  test('quando il rinnovo risponde 401 la cache si svuota, non solo i token', async () => {
    // Arrange — la pagina si apre davvero: rinnovo del gate, poi il profilo
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'access-opaco' }))
      .mockResolvedValueOnce(jsonResponse(200, PROFILE));
    const { queryClient, auth } = await mountApp('/profile', {
      refreshToken: OPAQUE_REFRESH
    });
    await screen.findByRole('textbox', { name: /Email/ });
    expect(queryClient.getQueryData(PROFILE_QUERY_KEY)).toBeDefined();

    // Act — il salvataggio incassa un 401, e il rinnovo che ne segue pure:
    // il refresh token non vale più, la sessione è persa davvero
    fetchMock
      .mockResolvedValueOnce(unauthorized())
      .mockResolvedValueOnce(unauthorized());
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Salva' }));

    // Assert — token cancellato **e** dati personali fuori dalla memoria
    await waitFor(() => {
      expect(localStorage.getItem(auth.REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
    });
    expect(auth.getSessionState()).toBe('unauthenticated');
    expect(queryClient.getQueryData(PROFILE_QUERY_KEY)).toBeUndefined();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });
});
