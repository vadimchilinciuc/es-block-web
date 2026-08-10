# `features/auth` — intento

**Stato (FE-M1a).** Le fondamenta ci sono: `session.ts` (store dei token, rinnovo
single-flight, `ensureSession`), `redirect.ts` (validazione del percorso di ritorno) e
i loro test. Il middleware `401 → refresh → retry` vive in `src/lib/api/client.ts`, e il
gate delle rotte in `src/routes/_auth.tsx`.

**Manca tutta la UI**: i form di login e registrazione sono segnaposto, e le pagine vere
arrivano con **FE-M1b**.

## Cosa ci va

Registrazione, login, logout, rinnovo dell'access token e protezione delle
rotte. Le rotte del backend sono già in piedi
(`ES-BLOCK-FASTIFY/src/routes/api/public/v1/auth/`):

| Rotta                                    | Risposta                                        |
| ---------------------------------------- | ----------------------------------------------- |
| `POST /api/public/v1/auth/register`      | `201` con `UserProfile`, **senza token**        |
| `POST /api/public/v1/auth/login`         | `200` con `AuthTokens` (access + refresh)       |
| `POST /api/public/v1/auth/refresh-token` | `200` con `AccessToken`, cioè **solo** l'access |

## Vincoli che valgono da subito

- **La registrazione non autentica.** Il `201` porta il profilo, non i token: dopo
  un `register` riuscito il client esegue `POST /auth/login` per entrare. Sono due
  passaggi, e l'utente non deve accorgersene — ma il codice sì.
- **Il signup chiede tre campi: `username`, `email`, `password`.** `avatar`,
  `platforms` e `social` non si impostano alla registrazione: si aggiungono dopo
  con `PUT /profile`. Non reintrodurli nel form di signup.

- **Il login non distingue** email inesistente da password sbagliata: il
  backend risponde `401` con un messaggio unico (`ADR-002` D4 del backend).
  La UI non deve reintrodurre la distinzione, né con un messaggio diverso né
  con una validazione «questa email non esiste».
- **Il wallet non è mai obbligatorio** (`docs/PROJECT_CONTEXT.md`): nessun
  flusso di auth può richiederlo. SIWE arriverà come _secondo_ metodo, mai
  come unico.
- Gli errori arrivano nel formato di `API_CONVENTIONS.md` e si mostrano con
  `ApiError` (`src/lib/api/errors.ts`), non con `error.message` grezzo.

## Gestione dei token — decisa, si applica

**`docs/adr/ADR-003-gestione-token.md`**, accettato. Non reinterpretarlo:

- **refresh token in `localStorage`**, **access token solo in memoria**;
- **token opachi**: il client non decodifica mai un JWT. Niente `exp`, niente
  claim, nessuna libreria di decode. Il `401` è l'unico segnale di invalidità;
- rinnovo **al `401`**, non proattivo, con **single-flight** (un solo refresh in
  volo) e **un solo** retry;
- **`401` ≠ errore di rete**: il `401` invalida e porta al login, un errore di
  rete non cancella nulla e non butta fuori nessuno;
- il logout cancella i token in locale; fino a M4 del BE **non è opponibile al
  server**, e non c'è modo di aggirarlo lato client.

I punti di innesto nel client sono `setAccessTokenProvider()` e `setSessionRecovery()`
(`src/lib/api/client.ts`), registrati da `session.ts` al suo import. La direzione degli
import è una sola — la sessione conosce il client, il client non conosce la sessione —
così il middleware rinnova i token senza che i due moduli si importino a vicenda.

## Decisioni ancora aperte

- cosa succede alle query in cache al logout: oggi `logout()` cancella i token e basta;
- propagazione del logout tra più tab (evento `storage`): `ADR-003` la classifica
  come nice-to-have, **non** requisito di FE-M1.
