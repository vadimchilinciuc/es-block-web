import { describe, expect, test } from 'vitest';

import {
  ApiError,
  cooldownUntilFrom,
  fieldErrorFrom,
  formErrorMessage,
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

  test('un detail senza path non combacia con nessun campo, e non fa danni', () => {
    // Arrange — nel contratto `path` e `message` sono opzionali: il 409 di
    // cooldown manda una voce che porta solo la data, e non nomina un campo
    const response = new Response(null, { status: 409 });
    const err = toApiError(response, {
      statusCode: 409,
      error: 'Conflict',
      message: 'Rientro non ancora possibile in questo gioco.',
      details: [{ cooldownUntil: '2026-08-25T10:00:00.000Z' }]
    });

    // Act & Assert — la voce c'è, ma non si attacca a nessun campo: il
    // messaggio resta quello in testa, che è dove deve stare
    expect(err.details).toHaveLength(1);
    expect(err.detailFor('/squadId')).toBeUndefined();
    expect(fieldErrorFrom(err, '/squadId')).toBeUndefined();
    expect(formErrorMessage(err)).toBe(
      'Rientro non ancora possibile in questo gioco.'
    );
    // …e la data si legge lo stesso: è il dato che rende il rifiuto azionabile
    expect(cooldownUntilFrom(err)?.toISOString()).toBe(
      '2026-08-25T10:00:00.000Z'
    );
  });

  test('un detail con path ma senza message non inventa un testo', () => {
    // Arrange
    const err = toApiError(new Response(null, { status: 400 }), {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Richiesta non valida.',
      details: [{ path: '/name' }]
    });

    // Act & Assert — `undefined`, non una stringa vuota: chi chiama deve poter
    // distinguere «nessun messaggio per questo campo» da «messaggio vuoto»
    expect(err.detailFor('/name')).toBeUndefined();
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
