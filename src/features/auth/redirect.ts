/**
 * Dove si torna dopo il login.
 *
 * Il parametro `redirect` viaggia nella barra degli indirizzi, quindi lo scrive
 * chiunque: accettarlo com'è sarebbe un open redirect, cioè un modo per far
 * atterrare un utente *appena autenticato* su un sito altrui che somiglia a
 * questo. Si accettano solo percorsi interni; tutto il resto diventa `/`.
 */

/** Dove si atterra quando non c'è un percorso valido da riprendere. */
export const DEFAULT_REDIRECT_PATH = '/';

export function safeRedirectPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) {
    // Copre `https://evil.com`, `javascript:…` e ogni altro valore con uno
    // schema: nessuno di questi comincia con `/`.
    return DEFAULT_REDIRECT_PATH;
  }

  // `//evil.com` comincia con `/` ma per il browser è protocol-relative, cioè
  // un'altra origin. `/\evil.com` è la stessa cosa scritta col backslash.
  if (value.startsWith('//') || value.startsWith('/\\')) {
    return DEFAULT_REDIRECT_PATH;
  }

  return value;
}
