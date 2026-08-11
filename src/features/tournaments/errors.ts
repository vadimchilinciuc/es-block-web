import { ApiError } from '@/lib/api/errors';

/**
 * «Ti mancano N token».
 *
 * Parente stretto del cooldown-con-data di FE-M2b, e per la stessa ragione: il
 * backend accompagna il `409` con un dato — qui `balance`, il saldo di chi ha
 * chiesto — e quel dato è ciò che trasforma un rifiuto in un'istruzione.
 * «Fondi insufficienti» dice che è andata male; «ti mancano 15 token» dice
 * quanto manca.
 *
 * Il conto è **aritmetica sui numeri del backend**, non una regola replicata:
 * il prezzo lo dà il torneo, il saldo lo dà l'errore, e la differenza non
 * decide niente — a decidere ha già deciso il server, rifiutando.
 *
 * `null` quando non è questo caso, così il chiamante ricade sul messaggio
 * normale invece di ricevere una frase inventata.
 */
const CONFLICT_STATUS = 409;

export function insufficientFundsMessage(
  error: unknown,
  ticketPrice: number
): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.statusCode !== CONFLICT_STATUS) return null;

  for (const detail of error.details) {
    if (typeof detail.balance !== 'number') continue;

    const missing = ticketPrice - detail.balance;
    // Un saldo che basta con un `409` addosso vuol dire che il conflitto era
    // un altro: non si scrive «ti mancano -5 token», si lascia parlare il
    // backend.
    if (missing <= 0) return null;

    return `Ti mancano ${missing} token: l’iscrizione ne costa ${ticketPrice} e il tuo saldo è ${detail.balance}.`;
  }

  return null;
}
