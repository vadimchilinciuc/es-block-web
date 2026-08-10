/**
 * Errori dell'API nel formato definito in `docs/API_CONVENTIONS.md` del
 * backend: ogni risposta con status >= 400 ha `statusCode`, `error`, `message`,
 * e `details` solo sugli errori di validazione.
 */

/** Un campo rifiutato dalla validazione JSON schema del backend. */
export interface ApiErrorDetail {
  path: string;
  message: string;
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

  /** Messaggio da mostrare per un campo del form, se il backend lo ha rifiutato. */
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
