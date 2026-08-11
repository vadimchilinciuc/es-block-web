/**
 * Errori dell'API nel formato definito in `docs/API_CONVENTIONS.md` del
 * backend: ogni risposta con status >= 400 ha `statusCode`, `error`, `message`,
 * e `details` solo sugli errori di validazione.
 */

/**
 * Un campo rifiutato dalla validazione JSON schema del backend.
 *
 * `path` e `message` sono **opzionali**, come nel contratto: una voce di
 * `details` non è per forza un campo rifiutato. Il `409` di cooldown ne porta
 * una con il solo `cooldownUntil`, e il `409` di fondi insufficienti una con il
 * solo `balance`: sono dati che rendono il rifiuto azionabile, non nomi di
 * campi. Dichiararli obbligatori qui era una promessa che il backend non fa.
 */
export interface ApiErrorDetail {
  path?: string;
  message?: string;
  /**
   * Solo sul `409` di cooldown del lock anti-mercenari: quando il rientro sarà
   * possibile. Il contratto lo dichiara qui dentro, accanto ai campi rifiutati
   * (`ErrorResponse.details[].cooldownUntil`), e non in un campo a sé.
   */
  cooldownUntil?: string;
  /**
   * Solo sul `409` di fondi insufficienti: il saldo attuale di chi ha chiesto.
   * Come `cooldownUntil`, è il dato che rende il rifiuto azionabile invece che
   * solo leggibile — «ti mancano N token» invece di «operazione non riuscita».
   */
  balance?: number;
}

/** Il corpo di una risposta di errore, come lo produce il backend. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
  details?: ApiErrorDetail[];
}

/** Vero se il corpo ricevuto rispetta il contratto degli errori. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Record<string, unknown>;
  return (
    typeof body['statusCode'] === 'number' &&
    typeof body['error'] === 'string' &&
    typeof body['message'] === 'string'
  );
}

/**
 * Errore applicativo che attraversa TanStack Query e arriva alla UI.
 * Porta con sé lo status, così il retry e i componenti possono decidere
 * senza ri-ispezionare la risposta.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly details: readonly ApiErrorDetail[];

  constructor(body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiError';
    this.statusCode = body.statusCode;
    this.error = body.error;
    this.details = body.details ?? [];
  }

  /**
   * Messaggio da mostrare per un campo del form, se il backend lo ha rifiutato.
   *
   * Una voce senza `path` non combacia con nessun campo, e una senza `message`
   * non ha niente da mostrare: in entrambi i casi si torna `undefined`, e chi
   * chiama ricade sul messaggio in testa al form. Nessuna delle due è un errore
   * da segnalare — sono le voci che portano `cooldownUntil` o `balance`.
   */
  detailFor(fieldPath: string): string | undefined {
    return this.details.find((d) => d.path === fieldPath)?.message;
  }
}

/**
 * Quando la richiesta non è mai arrivata a destinazione. È un caso diverso da
 * qualsiasi `4xx`/`5xx` — non c'è un `message` del backend da mostrare, perché
 * non c'è stata una risposta — e la UI deve dirlo in modo distinguibile: chi
 * legge «credenziali non valide» mentre in realtà è il wifi a essere caduto
 * cambia la password per niente.
 */
export const NETWORK_ERROR_MESSAGE =
  'Impossibile contattare il server. Controlla la connessione e riprova.';

/**
 * Il messaggio da mostrare in testa a un form. Per un `ApiError` è quello del
 * backend, già in italiano (`API_CONVENTIONS.md`) e da non riscrivere qui;
 * per tutto il resto — rete caduta, eccezione inattesa — è quello generico.
 */
export function formErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : NETWORK_ERROR_MESSAGE;
}

/**
 * Il messaggio per un campo, se il backend lo ha rifiutato nominandolo.
 * `path` è un **puntatore JSON** (`/email`), come lo produce il backend.
 */
export function fieldErrorFrom(
  error: unknown,
  path: string
): string | undefined {
  return error instanceof ApiError ? error.detailFor(path) : undefined;
}

/**
 * Costruisce un `ApiError` da una risposta HTTP fallita, senza mai fidarsi
 * del corpo: una risposta malformata (proxy, gateway, backend giù) non deve
 * trasformarsi in un `undefined` che risale silenziosamente fino alla UI.
 */
export function toApiError(response: Response, body: unknown): ApiError {
  if (isApiErrorBody(body)) return new ApiError(body);

  return new ApiError({
    statusCode: response.status,
    error: response.statusText || 'Error',
    message:
      response.status >= 500
        ? 'Errore del server. Riprova tra qualche istante.'
        : 'Risposta non riconosciuta dal server.'
  });
}

/**
 * Lo status del conflitto di dominio. È l'unico su cui il backend accompagna
 * `details` con una data: il lock anti-mercenari di 14 giorni (`ADR-005` del
 * backend) rifiuta l'ingresso in una squad con un `409`.
 */
const CONFLICT_STATUS = 409;

/**
 * La data in cui il cooldown scade, presa dal `409` che lo ha rifiutato.
 *
 * Serve a dire **quando** si potrà rientrare invece del solo «non puoi»: una
 * regola che si spiega prima è un'esperienza diversa da un errore che arriva
 * dopo il tentativo.
 *
 * L'ingresso non è dato fidato — è un corpo JSON arrivato dalla rete — quindi
 * qui non si assume niente: si restituisce `null` per tutto ciò che non è una
 * data leggibile, e non si lancia mai. Il caso insidioso è che
 * `new Date('garbage')` **non** lancia: produce un `Invalid Date`, il cui
 * `getTime()` è `NaN`. Senza quel controllo la data malformata passerebbe di
 * qui intatta e andrebbe a rompere la formattazione a schermo, cioè lontano
 * da dove si può capire cosa è successo.
 */
export function cooldownUntilFrom(error: unknown): Date | null {
  if (!(error instanceof ApiError)) return null;
  if (error.statusCode !== CONFLICT_STATUS) return null;

  for (const detail of error.details) {
    if (typeof detail.cooldownUntil !== 'string') continue;

    const parsed = new Date(detail.cooldownUntil);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }

  return null;
}
