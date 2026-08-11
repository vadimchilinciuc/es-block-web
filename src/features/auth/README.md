# `features/auth` — intento

**Stato (FE-M1b).** Le fondamenta sono di FE-M1a: `session.ts` (store dei token, rinnovo
single-flight, `ensureSession`), `redirect.ts` (validazione del percorso di ritorno) e
i loro test. Il middleware `401 → refresh → retry` vive in `src/lib/api/client.ts`, e il
gate delle rotte in `src/routes/_auth.tsx`.

**La UI c'è**: `src/routes/login.tsx` e `src/routes/register.tsx` sono pagine vere.
In questa cartella FE-M1b aggiunge `mutations.ts` (registrazione con login concatenato,
accesso, uscita) e `validation.ts` (vincoli client). Le pagine **usano** `session.ts`,
non lo reimplementano: nessuna delle due tocca i token direttamente.

I flussi sono coperti da `src/test/register-flow.test.tsx` e
`src/test/login-flow.test.tsx`.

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

## Vincoli di validazione: perché sono scritti a mano

`openapi-typescript` traduce i **tipi**, non i vincoli: `minLength` e `format` non
sopravvivono alla generazione, e in `schema.d.ts` `username` è uno `string` come tutti
gli altri. `validation.ts` contiene quindi una **copia dichiarata** di
`USERNAME_MIN_LENGTH` (3) e `PASSWORD_MIN_LENGTH` (8) del backend
(`src/schemas/auth/auth.schema.ts`), non una regola decisa qui. La validazione che conta
resta quella del server: se le due divergono vince il `400`, che finisce sul campo.

## Decisioni prese in FE-M1b

- **Al logout la cache di TanStack Query si svuota** (`useLogout()`): i dati personali
  non sopravvivono alla sessione. Su una PWA installata il dispositivo condiviso è la
  norma, non l'eccezione.
- **Il login accetta solo l'email**, perché è ciò che il contratto chiede: non esiste un
  accesso per nome utente, e non lo si simula lato client.

## Decisioni prese in FE-M1c

- **Anche il logout _forzato_ svuota la cache** — chiusa la decisione che FE-M1b aveva
  lasciato aperta. `session.ts` espone `onLogout(listener)`, un registro notificato da
  `logout()`, che è il **punto unico** di chiusura: ci passano sia l'uscita volontaria sia
  quella decisa dal middleware quando il refresh risponde `401`. A registrarsi è chi
  possiede il `QueryClient` (`RootLayout` in `src/routes/__root.tsx`), non la sessione a
  chiamarlo: la direzione degli import di `ADR-003` resta quella, e questo modulo continua
  a non conoscere TanStack Query. Test in `src/test/forced-logout.test.tsx`.
  `useLogout()` conserva il suo `queryClient.clear()`: è idempotente, e non fa dipendere
  l'uscita volontaria dal fatto che un componente sia montato.

## Decisioni ancora aperte

- propagazione del logout tra più tab (evento `storage`): `ADR-003` la classifica
  come nice-to-have, **non** requisito di FE-M1.
