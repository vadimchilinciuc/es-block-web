import { screen } from '@testing-library/react';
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
 * Registrazione vista da fuori: si compila il form e si guarda dove si atterra.
 * Il `201` **non porta token**, quindi ogni percorso qui dentro dipende da una
 * seconda richiesta — il login — che può andare come vuole.
 */

const CREDENTIALS = {
  username: 'giocatore',
  email: 'giocatore@example.com',
  password: 'password-lunga'
};

const CREATED_PROFILE = {
  id: 'profilo-1',
  username: CREDENTIALS.username,
  email: CREDENTIALS.email,
  roles: ['Player'],
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z'
};

const TOKENS = { accessToken: 'access-opaco', refreshToken: 'refresh-opaco' };

async function fillRegisterForm() {
  const user = userEvent.setup();
  await user.type(
    await screen.findByRole('textbox', { name: /Nome utente/ }),
    CREDENTIALS.username
  );
  await user.type(
    screen.getByRole('textbox', { name: /Email/ }),
    CREDENTIALS.email
  );
  await user.type(screen.getByLabelText(/Password/), CREDENTIALS.password);
  await user.click(screen.getByRole('button', { name: 'Crea account' }));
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

describe('registrazione', () => {
  test('il 201 concatena il login e lascia l’utente dentro, con un solo POST /auth/login', async () => {
    // Arrange — coda: prima il register, poi il login che il client fa da sé
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, CREATED_PROFILE))
      .mockResolvedValueOnce(jsonResponse(200, TOKENS));
    const { router, auth } = await mountApp('/register');

    // Act
    await fillRegisterForm();

    // Assert — si atterra sulla home, autenticati
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ES-BLOCK' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(auth.getSessionState()).toBe('authenticated');
    // Un solo login: il concatenamento non deve ritentare da sé
    expect(callsTo('/auth/login')).toHaveLength(1);
    expect(callsTo('/auth/register')).toHaveLength(1);
  });

  test('se il login dopo il 201 fallisce si va al login con un messaggio: l’account esiste', async () => {
    // Arrange — il register riesce, il login che segue no
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, CREATED_PROFILE))
      .mockResolvedValueOnce(
        jsonResponse(500, {
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'Internal Server Error'
        })
      );
    const { router } = await mountApp('/register');

    // Act
    await fillRegisterForm();

    // Assert — pagina di accesso, con l'esito raccontato per quello che è
    expect(
      await screen.findByRole('heading', { name: 'Accedi' })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(
      screen.getByText('Account creato. Accedi con le tue credenziali.')
    ).toBeInTheDocument();
    // E **non** un fallimento di registrazione: nessun messaggio d'errore
    expect(
      screen.queryByText(/Impossibile contattare il server/)
    ).not.toBeInTheDocument();
  });

  test('il 409 con details finisce sul campo, e il form resta compilato', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(
      jsonResponse(409, {
        statusCode: 409,
        error: 'Conflict',
        message: 'Email già registrata',
        details: [{ path: '/email', message: 'Email già registrata' }]
      })
    );
    const { router } = await mountApp('/register');

    // Act
    await fillRegisterForm();

    // Assert — l'errore è legato al campo email, non in testa al form
    const email = await screen.findByRole('textbox', { name: /Email/ });
    expect(email).toHaveAttribute('aria-invalid', 'true');
    // Legato via `aria-describedby`: chi non vede lo schermo sente il messaggio
    // insieme al campo, non come un testo qualsiasi nella pagina.
    expect(email).toHaveAccessibleDescription(/Email già registrata/);

    // I dati inseriti non si perdono: si corregge un campo, non si ricomincia
    expect(email).toHaveValue(CREDENTIALS.email);
    expect(screen.getByRole('textbox', { name: /Nome utente/ })).toHaveValue(
      CREDENTIALS.username
    );
    expect(screen.getByLabelText(/Password/)).toHaveValue(CREDENTIALS.password);
    expect(router.state.location.pathname).toBe('/register');
    // Nessun login tentato: la registrazione non è avvenuta
    expect(callsTo('/auth/login')).toHaveLength(0);
  });
});
