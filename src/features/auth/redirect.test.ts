import { describe, expect, test } from 'vitest';

import { safeRedirectPath } from '@/features/auth/redirect';

/**
 * Il parametro `redirect` arriva dall'URL, quindi è input di chiunque. Un
 * open redirect qui è particolarmente cattivo: colpisce l'utente nel momento
 * esatto in cui si è appena autenticato.
 */
describe('safeRedirectPath', () => {
  test('accetta un percorso interno', () => {
    expect(safeRedirectPath('/profile')).toBe('/profile');
    expect(safeRedirectPath('/profile?tab=clan')).toBe('/profile?tab=clan');
  });

  test('scarta un URL con protocollo', () => {
    expect(safeRedirectPath('https://evil.com')).toBe('/');
    expect(safeRedirectPath('javascript:alert(1)')).toBe('/');
  });

  test('scarta il protocol-relative, che comincia con / ma porta altrove', () => {
    expect(safeRedirectPath('//evil.com')).toBe('/');
    expect(safeRedirectPath('/\\evil.com')).toBe('/');
  });

  test('scarta ciò che non è una stringa', () => {
    expect(safeRedirectPath(undefined)).toBe('/');
    expect(safeRedirectPath(['/profile'])).toBe('/');
  });
});
