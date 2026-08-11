import { describe, expect, test } from 'vitest';

import {
  ApiError,
  cooldownUntilFrom,
  isApiErrorBody,
  toApiError
} from '@/lib/api/errors';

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

describe('cooldownUntilFrom', () => {
  /** Il 409 del lock anti-mercenari, come lo manda il backend. */
  function cooldownConflict(details?: unknown): ApiError {
    return toApiError(new Response(null, { status: 409 }), {
      statusCode: 409,
      error: 'Conflict',
      message: 'Rientro non ancora possibile in questo gioco.',
      ...(details === undefined ? {} : { details })
    });
  }

  test('legge la data quando il backend la manda', () => {
    // Arrange
    const error = cooldownConflict([
      {
        path: '/squadId',
        message: 'cooldown attivo',
        cooldownUntil: '2026-08-25T10:00:00.000Z'
      }
    ]);

    // Act
    const until = cooldownUntilFrom(error);

    // Assert
    expect(until).toBeInstanceOf(Date);
    expect(until?.toISOString()).toBe('2026-08-25T10:00:00.000Z');
  });

  test('null se il details c’è ma la data non c’è', () => {
    // Arrange — un 409 di conflitto qualsiasi, senza cooldown
    const error = cooldownConflict([
      { path: '/name', message: 'nome già in uso' }
    ]);

    // Act & Assert
    expect(cooldownUntilFrom(error)).toBeNull();
  });

  test('null su una data malformata, senza lanciare', () => {
    // Arrange — `new Date('not-a-date')` non lancia: produce un Invalid Date,
    // ed è quello il percorso che deve restituire null
    const error = cooldownConflict([
      {
        path: '/squadId',
        message: 'cooldown attivo',
        cooldownUntil: 'not-a-date'
      }
    ]);

    // Act
    const until = cooldownUntilFrom(error);

    // Assert — null per valore, non per eccezione
    expect(until).toBeNull();
  });

  test('null quando details non c’è affatto', () => {
    // Arrange
    const error = cooldownConflict();

    // Act & Assert
    expect(error.details).toEqual([]);
    expect(cooldownUntilFrom(error)).toBeNull();
  });

  test('null fuori dal 409, e su ciò che non è un ApiError', () => {
    // Arrange — la stessa data, ma su uno status che il contratto non prevede
    const wrongStatus = toApiError(new Response(null, { status: 400 }), {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Richiesta non valida.',
      details: [{ path: '/squadId', cooldownUntil: '2026-08-25T10:00:00.000Z' }]
    });

    // Act & Assert
    expect(cooldownUntilFrom(wrongStatus)).toBeNull();
    expect(cooldownUntilFrom(new TypeError('Failed to fetch'))).toBeNull();
    expect(cooldownUntilFrom(null)).toBeNull();
  });
});
