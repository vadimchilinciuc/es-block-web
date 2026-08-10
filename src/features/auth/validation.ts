/**
 * Validazione client delle credenziali.
 *
 * **Perché queste costanti stanno qui e non arrivano dal contratto generato.**
 * `openapi-typescript` traduce i tipi, non i vincoli: `minLength`, `format` e
 * `pattern` non sopravvivono alla generazione, e in `schema.d.ts` `username` è
 * un `string` come tutti gli altri. I numeri qui sotto sono quindi una **copia
 * dichiarata** di `USERNAME_MIN_LENGTH` e `PASSWORD_MIN_LENGTH` di
 * `../ES-BLOCK-FASTIFY/src/schemas/auth/auth.schema.ts`, non una scelta di
 * prodotto presa qui.
 *
 * Resta vero che la validazione **vera** è quella del backend: questa serve a
 * non far partire una richiesta destinata al `400`, e se le due divergono
 * vince il `400`, che finisce sul campo via `ApiError.detailFor()`.
 */

/** Come nel backend: `USERNAME_MIN_LENGTH`. */
export const USERNAME_MIN_LENGTH = 3;

/** Come nel backend: `PASSWORD_MIN_LENGTH`. */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * `format: 'email'` di Ajv, approssimato. Non si cerca di essere più severi del
 * backend: un indirizzo valido rifiutato qui è un utente che non può
 * registrarsi, mentre uno invalido che passa incassa un `400` e va sul campo.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUsername(value: string): string | undefined {
  if (value.trim().length === 0) return 'Inserisci un nome utente.';
  if (value.trim().length < USERNAME_MIN_LENGTH) {
    return `Il nome utente deve avere almeno ${USERNAME_MIN_LENGTH} caratteri.`;
  }
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  if (value.trim().length === 0) return 'Inserisci un indirizzo email.';
  if (!EMAIL_PATTERN.test(value.trim())) {
    return 'Inserisci un indirizzo email valido.';
  }
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (value.length === 0) return 'Inserisci una password.';
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `La password deve avere almeno ${PASSWORD_MIN_LENGTH} caratteri.`;
  }
  return undefined;
}

/**
 * La password al login **non si valida per lunghezza**: una regola cambiata nel
 * tempo lascerebbe fuori dal proprio account chi ha una password più vecchia
 * della regola. Si controlla solo che ci sia qualcosa da mandare.
 */
export function validateRequired(
  value: string,
  message: string
): string | undefined {
  return value.length === 0 ? message : undefined;
}
