/**
 * Paginazione, nel formato di `API_CONVENTIONS.md` §2 del backend:
 * `page` 1-based, `limit` fra 1 e 100, risposta `{ data, page, limit, total }`.
 *
 * Stava dentro `features/clans` finché a paginare era solo quel dominio. Con i
 * tornei sono due, e una seconda copia di queste dieci righe divergerebbe alla
 * prima modifica — non domani, ma il giorno che qualcuno corregge un `Math.max`
 * in un file solo.
 */

/** La prima pagina secondo il contratto: `page` è 1-based, non 0-based. */
export const FIRST_PAGE = 1;

/**
 * Quante pagine copre un totale. È `1` anche quando non c'è niente: una lista
 * vuota è «pagina 1 di 1», non «pagina 1 di 0».
 */
export function pageCount(total: number, limit: number): number {
  if (limit <= 0) return FIRST_PAGE;
  return Math.max(FIRST_PAGE, Math.ceil(total / limit));
}

/**
 * La pagina letta da un indirizzo, **normalizzata invece che validata**.
 *
 * Il contratto risponde `400` a `page` fuori intervallo invece di correggerlo
 * in silenzio, quindi un URL scritto a mano — `?page=0`, `?page=abc`,
 * `?page=-3` — arriverebbe al backend così com'è e tornerebbe come errore a
 * schermo. Un indirizzo storpiato non è un errore dell'utente da mostrare: è un
 * valore da riportare al primo valore sensato.
 */
export function normalizePage(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return FIRST_PAGE;
  return Math.max(FIRST_PAGE, Math.floor(value));
}
