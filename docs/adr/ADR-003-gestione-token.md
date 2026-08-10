# ADR-003 — Dove vivono i token e come si rinnovano

**Stato:** accettato · **Data:** 2026-08-10
**Vincoli a monte (BE):** token consegnati nel corpo JSON (niente cookie);
refresh senza rotazione né revoca fino a M4 (debito BE registrato);
POST /auth/refresh-token restituisce solo l'access (schema AccessToken);
TTL di sviluppo: access 15 min, refresh 7 gg (env JWT_ACCESS_TTL /
JWT_REFRESH_TTL).

## Decisione

- **Refresh token: `localStorage`.** L'app è una PWA installata con flussi
  Player mobile-first: un login a ogni rilancio è inaccettabile per il
  prodotto. Rischio accettato: XSS può esfiltrarlo e, fino a M4, un furto
  non è revocabile — finestra massima 7 giorni (TTL attuale).
- **Access token: solo memoria.** Mai persistito; si riottiene dal refresh.
- **Token opachi.** Il client non decodifica mai i JWT (niente exp, niente
  claim). Il 401 è l'unico segnale di invalidità; il BE garantisce 401
  anche per token del tipo sbagliato.

## Orchestrazione

- **Avvio:** refresh presente in localStorage → silent refresh prima di
  montare le rotte autenticate; assente o 401 → login.
  **401 ≠ errore di rete:** il 401 invalida e porta al login; un errore di
  rete non cancella il token e non forza il login.
- **Interceptor:** risposta 401 → refresh → retry, una sola volta; se il
  refresh fallisce con 401 → logout locale e redirect al login.
- **Single-flight:** un solo refresh in volo; le richieste concorrenti
  attendono il suo esito.
- **Logout:** cancellazione locale dei due token. Fino a M4 il logout non è
  opponibile al server: il refresh token resta tecnicamente valido fino a
  scadenza (debito BE, non aggirabile lato client).
- Multi-tab (propagazione del logout via evento `storage`): nice-to-have,
  non requisito di FE-M1.

## Conseguenze accettate

- Senza rotazione la scadenza è dura: re-login ogni 7 giorni anche per
  utenti attivi. Diventerà "sessione infinita finché attiva" con la
  rotazione di M4.
- Nessuna pseudo-mitigazione client-side (fingerprint, cifratura del token
  in localStorage): teatro di sicurezza contro XSS, escluso per principio.
  Le mitigazioni vere: nessuno script di terze parti, niente
  dangerouslySetInnerHTML, CSP severa appena esiste un hosting.

## Trigger di revisione (espliciti)

1. Hosting/origin di produzione deciso **e** M4 chiuso (rotazione/revoca):
   si riapre l'ADR per valutare refresh in cookie HttpOnly (richiede
   modifica di contratto BE, da negoziare).
2. Qualunque allungamento del TTL del refresh oltre 7 gg: decisione
   congiunta FE+BE (sposta il rischio).

---

## Alternative respinte

### Alternativa A — Memoria pura, nessuna persistenza

- **In sintesi:** access e refresh token vivono entrambi solo in memoria, e
  spariscono a ogni chiusura dell'app.
- **A favore:** è la posizione più solida contro XSS: a riposo non c'è nulla da
  rubare, perché non c'è nulla di scritto. Nessuna finestra di furto non
  revocabile, che è esattamente il debito che il BE si porta fino a M4.
- **Contro:** ogni rilancio della PWA è un login. Su un'app installata, aperta
  dalla schermata Home per controllare un bracket o caricare uno screenshot fra
  una partita e l'altra, è il gesto più frequente del prodotto.
- **Perché scartata:** sacrifica il prodotto per un rischio che il TTL di 7
  giorni già limita. La sicurezza che nessuno usa non protegge nessuno.

### Alternativa B — `sessionStorage` per il refresh token

- **In sintesi:** persistenza limitata alla singola sessione del contesto di
  navigazione, che si azzera alla chiusura.
- **A favore:** sembra una via di mezzo — sopravvive a un reload, non sopravvive
  alla chiusura.
- **Contro:** nella PWA installata **ogni rilancio è una sessione nuova**, quindi
  il token è già sparito quando servirebbe. E resta comunque leggibile da XSS
  finché la sessione è viva: non si guadagna nulla sul fronte che conta.
- **Perché scartata:** equivale alla memoria pura quanto a esperienza d'uso, con
  in più il codice di persistenza da scrivere e mantenere. Il peggio dei due.

### Alternativa C — Refresh token in cookie `HttpOnly`

- **In sintesi:** il refresh token non passa mai per JavaScript: lo imposta il
  server e il browser lo rimanda da solo.
- **A favore:** è la risposta giusta al problema giusto — un XSS non può leggere
  un cookie `HttpOnly`, e il debito di revoca diventa gestibile lato server.
- **Contro:** **non è nel contratto BE odierno**, che consegna i token nel corpo
  JSON. Richiede una modifica del backend, e presuppone una decisione che non è
  stata presa: dominio e origin di produzione, perché da lì dipendono `SameSite`,
  la necessità di CORS con credenziali e l'esposizione a CSRF.
- **Perché scartata:** non scartata nel merito, **rimandata**. È il candidato
  esplicito del trigger di revisione 1: quando hosting e origin saranno decisi e
  M4 avrà chiuso rotazione e revoca, questo ADR si riapre per valutarla.

### Non fare nulla

- **Cosa comporta:** la scelta la prende chi scrive per primo la schermata di
  login, e diventa definitiva senza che nessuno l'abbia discussa.
- **Perché scartata:** dove vive un token è una decisione di sicurezza. Presa per
  inerzia, si scopre solo quando è già costosa da cambiare.

---

## Verifica

Verificata da FE-M1a. Dove non è indicato altro, il test è in
`src/features/auth/session.test.ts`.

- [x] L'access token non compare mai in `localStorage` né in `sessionStorage`
      (controllo a mano in DevTools, e nessuna scrittura nel codice)
      → test «il login persiste solo il refresh token»; le tre sole scritture di
      storage dell'app stanno in `src/features/auth/session.ts`
- [x] Nessun punto del client decodifica un JWT: nessuna libreria di decode tra
      le dipendenze, nessuna lettura di `exp`
      → i test girano con token **non** JWT: un decode li spaccherebbe
- [x] Due richieste che si scontrano con un access token scaduto producono
      **un solo** `POST /auth/refresh-token` (test)
      → test «tre ensureSession concorrenti»
- [x] Un refresh fallito con 401 porta al login; un errore di rete **no** (test)
      → due test in «401 e caduta di rete non sono la stessa cosa», più
      «con la rete caduta non si finisce al login» in `src/test/auth-gate.test.tsx`
- [x] Il retry dopo il refresh avviene una sola volta: un 401 che si ripete non
      genera un ciclo (test)
      → test «un 401 che si ripete dopo il rinnovo»

Resta da fare a mano, quando ci sarà un login vero da eseguire (FE-M1b): la
lettura di DevTools su un'app installata.

## Riferimenti

- `docs/adr/ADR-002-contratto-api-generato.md` — il contratto da cui vengono
  `AuthTokens` e `AccessToken`
- `src/lib/api/client.ts` — `setAccessTokenProvider()`, il punto di innesto
- `src/features/auth/README.md` — il flusso di registrazione e login
- `docs/MILESTONE_TRACKER.md` — FE-M1, sezione «Auth contro l'API vera»
