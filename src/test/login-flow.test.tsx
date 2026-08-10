import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { API_BASE, fetchMock, jsonResponse, mountApp } from '@/test/harness';

/**
 * Accesso: cosa vede l'utente quando va male, e dove atterra quando va bene.
 */

const CREDENTIALS = {
  email: 'giocatore@example.com',
  password: 'password-lunga'
};
const TOKENS = { accessToken: 'access-opaco', refreshToken: 'refresh-opaco' };

const PROFILE = {
  id: 'profilo-1',
  username: 'giocatore',
  email: CREDENTIALS.email,
  roles: ['Player'],
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z'
};

async function fillLoginForm() {
  const user = userEvent.setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Email/ }),
    CREDENTIALS.email
  );
  await user.type(screen.getByLabelText(/Password/), CREDENTIALS.password);
  await user.click(screen.getByRole('button', { name: 'Accedi' }));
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

describe('accesso', () => {
  test('il 401 dà un messaggio generico in testa, mai appeso a un campo', async () => {
    // Arrange — il backend non dice **quale** dei due è sbagliato (ADR-002 D4)
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Credenziali non valide'
      })
    );
    await mountApp('/login');

    // Act
    await fillLoginForm();

    // Assert — il messaggio c'è, in testa al form
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Credenziali non valide'
    );

    // …e nessuno dei due campi è marcato: la UI non ricostruisce la
    // distinzione che il backend si rifiuta di fare
    const email = screen.getByRole('textbox', { name: /Email/ });
    const password = screen.getByLabelText(/Password/);
    expect(email).toHaveAttribute('aria-invalid', 'false');
    expect(password).toHaveAttribute('aria-invalid', 'false');
    expect(email).not.toHaveAccessibleDescription(/Credenziali/);
    expect(password).not.toHaveAccessibleDescription(/Credenziali/);
  });

  test('un errore di rete si distingue dal 401 e non svuota il form', async () => {
    // Arrange
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await mountApp('/login');

    // Act
    await fillLoginForm();

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Impossibile contattare il server/
    );
    expect(screen.getByRole('textbox', { name: /Email/ })).toHaveValue(
      CREDENTIALS.email
    );
    expect(screen.getByLabelText(/Password/)).toHaveValue(CREDENTIALS.password);
  });

  test('dopo l’accesso si torna dove si stava andando', async () => {
    // Arrange — login, poi il profilo che la pagina di destinazione carica
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, TOKENS))
      .mockResolvedValueOnce(jsonResponse(200, PROFILE));
    const { router } = await mountApp('/login?redirect=%2Fprofile');

    // Act
    await fillLoginForm();

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Profilo' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
  });

  test('un redirect verso un’altra origin non viene seguito: si atterra su /', async () => {
    // Arrange — `//evil.com` è protocol-relative: per il browser è un altro sito
    fetchMock.mockResolvedValueOnce(jsonResponse(200, TOKENS));
    const { router } = await mountApp('/login?redirect=%2F%2Fevil.com');

    // Act
    await fillLoginForm();

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ES-BLOCK' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
