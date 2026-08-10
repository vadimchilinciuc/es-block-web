import { describe, expect, test } from 'vitest';

import { ApiError, isApiErrorBody, toApiError } from '@/lib/api/errors';

describe('toApiError', () => {
  test('usa il corpo del backend quando rispetta il formato di API_CONVENTIONS', () => {
    // Arrange
    const response = new Response(null, { status: 401 });
    const body = {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Credenziali non valide.'
    };

    // Act
    const err = toApiError(response, body);

    // Assert
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Credenziali non valide.');
  });

  test('espone i details di validazione per campo', () => {
    // Arrange
    const response = new Response(null, { status: 400 });
    const body = {
      statusCode: 400,
      error: 'Bad Request',
      message: 'body/password must NOT have fewer than 8 characters',
      details: [
        { path: '/password', message: 'must NOT have fewer than 8 characters' }
      ]
    };

    // Act
    const err = toApiError(response, body);

    // Assert
    expect(err.detailFor('/password')).toBe(
      'must NOT have fewer than 8 characters'
    );
    expect(err.detailFor('/email')).toBeUndefined();
  });

  test('non fa trapelare un corpo malformato: un 5xx resta un messaggio generico', () => {
    // Arrange — es. un proxy che risponde HTML al posto del backend
    const response = new Response(null, {
      status: 502,
      statusText: 'Bad Gateway'
    });

    // Act
    const err = toApiError(response, '<html>nginx</html>');

    // Assert
    expect(err.statusCode).toBe(502);
    expect(err.message).toBe('Errore del server. Riprova tra qualche istante.');
    expect(err.details).toEqual([]);
  });
});

describe('isApiErrorBody', () => {
  test('rifiuta null e oggetti a cui manca un campo obbligatorio', () => {
    expect(isApiErrorBody(null)).toBe(false);
    expect(isApiErrorBody({ statusCode: 400, error: 'Bad Request' })).toBe(
      false
    );
  });
});
