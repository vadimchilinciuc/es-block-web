# es-block-web — Milestone Tracker

**Ultimo aggiornamento:** 11/08/2026 — le due verifiche a mano sono state eseguite:
**FE-M1 è chiusa sul risultato**. L'app si installa da Chrome e si apre in finestra
propria; DevTools conferma il criterio 1 di `ADR-003` (solo il refresh token è persistito).
Nello stesso giorno il contratto è stato **rigenerato dopo M3-B** del backend: entrano le
rotte e i tipi dei tornei, e `Squad` acquista `platform`.
**Milestone attiva:** nessuna — FE-M1 completata l'11/08/2026. FE-M2 resta una bozza, ma
**non è più bloccata**: la sua unica dipendenza dichiarata (lo schema `Squad`) è chiusa.
L'invito all'installazione nella UI è uscito dalla milestone → Backlog.

**Regola:** si lavora su una milestone alla volta, e ogni componente nuovo deve chiudere
una voce esplicita della checklist. Dopo ogni blocco completato, questo file si aggiorna.

Legenda:

- `[x]` completato e verificato;
- `[>]` attività corrente;
- `[~]` esiste ma parziale, non verificato o con debito noto;
- `[ ]` da fare;
- `[?]` da definire insieme — nessuna decisione presa.

---

## Dipendenza dal backend

Il frontend non può andare oltre il backend. Stato lato `../ES-BLOCK-FASTIFY` al
10/08/2026:

| Milestone BE           | Stato                                               | Cosa sblocca qui              |
| ---------------------- | --------------------------------------------------- | ----------------------------- |
| M1 Fondamenta          | committata; spec OpenAPI 3.1                        | **FE-M1**: auth e profilo     |
| M2 Clan e Squad        | contratto clan/squad già nello spec                 | FE-M2 (bozza, ora apribile)   |
| M3 Torneo end-to-end   | **M3-B committata**: rotte e tipi tornei nello spec | FE-M3                         |
| M4 Economia e leghe    | non iniziata                                        | saldo, biglietti, classifiche |
| M5 Verifica screenshot | non iniziata                                        | upload e dispute              |
| M6 On-chain            | non iniziata                                        | claim NFT, withdraw, SIWE     |

---

# FE-M0 — Scaffolding (fotografia)

**Stato:** non è una milestone «completata» nel senso di prodotto: è ciò che esiste nel
repo oggi. Le voci `[~]` sono presenti ma con un debito accertato.

## Toolchain

- [x] React 19 + Vite 7, TypeScript 5.9 strict (+ `noUncheckedIndexedAccess`,
      `exactOptionalPropertyTypes`, `noUnusedLocals/Parameters`)
- [x] `npm run dev` serve una pagina segnaposto su `:3000`, con proxy `/api` → `:3001`
- [x] `npm run typecheck` pulito (verificato anche in negativo: un errore introdotto di
      proposito fa fallire il comando)
- [x] `npm run build` produce `dist/` con `manifest.webmanifest`, `sw.js`, workbox
- [x] ESLint 9 flat **type-checked** + Prettier, resi non conflittuali da
      `eslint-config-prettier` in coda alla config
- [x] husky + lint-staged attivi: pre-commit esegue `prettier --write` e poi `eslint --fix`
- [x] Alias `@/` → `src/`

## Struttura e UI

- [x] `src/routes/` con routing file-based TanStack Router (`routeTree.gen.ts` generato)
- [x] `src/components/AppShell.tsx` — contenitore comune, mobile-first
- [x] `src/features/auth/` e `src/features/profile/` — **vuote**, con README di intento
      e l'elenco delle decisioni ancora aperte
- [x] `src/styles/index.css` — Tailwind 4 CSS-first, token in `@theme`, tema dark unico
- [x] Pagina 404 esplicita (una rotta sbagliata non dà una pagina bianca)

## Dati e contratto API

- [x] TanStack Query con client unico: nessun retry sui 4xx, nessun retry sulle mutation
- [x] `openapi-fetch` + `unwrap()` che lancia `ApiError` su ogni status ≥ 400
- [x] `ApiError` conforme a `API_CONVENTIONS.md` del backend, con `detailFor(campo)`
- [x] Innesto del token pronto e neutro (`setAccessTokenProvider`), che **non decide**
      dove il token viene conservato
- [x] Script `api:generate` pronto
- [x] `src/lib/api/schema.d.ts` generato dallo spec OpenAPI 3.1 reale del backend:
      tipi nominati (`UserProfile`, `AuthTokens`, `AccessToken`, `ErrorResponse`, …),
      auth + profile + clan + squad + tornei
- [~] I tipi generati non fermano un campo **in eccesso** nel corpo di una richiesta:
  mancante e di tipo sbagliato sì, di troppo no

## PWA

- [x] `vite-plugin-pwa` in `generateSW` + `autoUpdate`. **Spento in `dev`**
      (`devOptions.enabled: false`): la PWA si verifica su `npm run preview`
- [x] Manifest completo: `name`, `short_name`, `start_url`, `scope`,
      `display: standalone`, `theme_color`, `background_color`, `lang: it`
- [x] Icone 192, 512 e 512 maskable + `apple-touch-icon` + `favicon.svg`
- [x] Le risposte dell'API **non** vengono messe in cache dal service worker
- [~] Le icone sono un segnaposto grafico generato, non un logo
- [ ] Installazione verificata a mano da Chrome (voce di FE-M1)

## Test

- [x] Vitest + Testing Library + jsdom, `setup.ts` con `cleanup` dopo ogni test
- [x] 6 test verdi: avvio dell'app sulla rotta `/`, pagina 404, normalizzazione errori
- [ ] Coverage
- [ ] Test end-to-end

## Documentazione

- [x] `CLAUDE.md` (150 righe), `docs/PROJECT_CONTEXT.md`, questo tracker
- [x] `docs/adr/`: `ADR-000` template, `ADR-001` stack, `ADR-002` contratto API,
      `ADR-003` gestione dei token
- [x] `.claude/agents/`: `frontend-engineer`, `ui-reviewer`, `test-engineer`
- [x] README per `src/lib/api/`, `src/features/auth/`, `src/features/profile/`

## Assente

CI, coverage, test e2e, gestione del token, qualsiasi schermata di prodotto,
design system, i18n, telemetria, error boundary.

---

# FE-M1 — «La PWA si installa e l'auth funziona»

**Obiettivo in una riga:** un utente installa l'app dal browser, si registra, entra,
vede il proprio profilo, e la sessione sopravvive alla scadenza dell'access token.

**Criterio di chiusura:** tutte le voci sotto sono `[x]`, con l'app che parla con il
backend **reale** — non con dati finti.

## Prerequisito

- [x] Backend acceso su `:3001` e `npm run api:generate` eseguito (`ADR-002`).
      `schema.d.ts` è il contratto vero, ed è committato

## Decisione presa prima di scrivere codice

- [x] **Dove vive l'access token, dove il refresh token, e quando si rinnova** →
      **`docs/adr/ADR-003-gestione-token.md`**, accettato. In breve: refresh token in
      `localStorage` (una PWA installata non può chiedere il login a ogni rilancio),
      access token **solo in memoria**, token **opachi** (il client non decodifica mai
      un JWT: il `401` è l'unico segnale), refresh **single-flight** con un solo retry.
      **Refresh token:** il BE non ruota né revoca il refresh token, per decisione
      registrata nel BE con chiusura prevista in M4 (revoca o `tokenVersion`); il FE
      progetta assumendo assenza di rotazione, senza aggirarla lato client

## App installabile

FE-M1b ha verificato ciò che è verificabile da riga di comando: su `npm run preview`,
`manifest.webmanifest` risponde `200 application/manifest+json` e `sw.js`
`200 text/javascript` (il `Content-Type`, non il solo status — trappola 1 di
`docs/ENVIRONMENT_NOTES.md`). Il resto richiede un browser vero, o codice non ancora
scritto.

Le **due verifiche a mano** sono state eseguite da Sanji: non erano codice da scrivere,
era un browser da aprire.

- [x] **Installazione da Chrome, su desktop** — `npm run preview` su `localhost`, poi il
      click su «Installa»: che Chrome proponga l'installazione, e che l'app installata si
      apra in finestra propria, senza barra del browser — **verificato 11/08/2026**
      **Esito:** Chrome propone l'installazione, l'app si apre in finestra propria, la voce
      ES-BLOCK compare nel menu Start e la riapertura dall'icona funziona.
      Due controlli che stavano in questa voce **non** sono stati fatti qui e sono usciti
      da FE-M1 → Backlog: icona e nome su Android, e il reload dopo un nuovo build
- [x] **DevTools sull'app installata** — criterio 1 di `ADR-003`: l'access token non
      compare né in `localStorage` né in `sessionStorage`. È l'unico criterio dell'ADR che
      i test non possono chiudere da soli, ed è segnato lì come «da fare a mano quando ci
      sarà un login vero» — **verificato 11/08/2026**
      **Esito:** in Local Storage la sola chiave `es-block:refresh-token`, Session Storage
      vuoto, e l'access token — visibile nella risposta di `/auth/login` — non è persistito

## Auth contro l'API vera

- [x] Pagina **registrazione** → `POST /api/public/v1/auth/register` (solo `username`,
      `email`, `password`), con gli errori di validazione mostrati **sul campo** che li
      ha causati (via `ApiError.detailFor`) — `src/routes/register.tsx`, test «il 409 con
      details finisce sul campo» in `src/test/register-flow.test.tsx`
- [x] Il `201` di register **non porta token**: dopo la registrazione il client esegue
      `login` da solo — `useRegister()` in `src/features/auth/mutations.ts`, test «il 201
      concatena il login» (che conta **un solo** `POST /auth/login`). Se quel login
      fallisce l'account esiste comunque, e si va a `/login` con il messaggio giusto
      invece di far ritentare una registrazione che darebbe 409 — test «se il login dopo
      il 201 fallisce»
- [x] Pagina **login** → `POST /api/public/v1/auth/login`. Il `401` mostra il messaggio
      unico del backend: la UI **non** distingue email inesistente da password sbagliata
      (`ADR-002` del backend, D4) — `src/routes/login.tsx`, test «il 401 dà un messaggio
      generico in testa, mai appeso a un campo» in `src/test/login-flow.test.tsx`
- [x] **Logout**: token cancellati in locale (`logout()` in
      `src/features/auth/session.ts`, FE-M1a) **e cache di TanStack Query svuotata** —
      decisione presa in FE-M1b: i dati personali non sopravvivono alla sessione.
      `useLogout()` in `src/features/auth/mutations.ts`, test «uscendo dalla sessione la
      cache non sopravvive». Fino a M4 del BE **non è opponibile al server** (`ADR-003`)
- [x] Lo svuotamento vale anche per il logout **forzato** — quello deciso dal middleware
      quando il rinnovo risponde `401`, che non passa da nessun hook di React. FE-M1c:
      `session.ts` espone `onLogout()`, un registro notificato da `logout()`, cioè dal
      punto unico di chiusura; a registrarsi è chi possiede il `QueryClient`
      (`RootLayout` in `src/routes/__root.tsx`). La direzione degli import di `ADR-003`
      resta intatta: la sessione **non** conosce TanStack Query. Test «quando il rinnovo
      risponde 401 la cache si svuota, non solo i token»
      (`src/test/forced-logout.test.tsx`)
- [x] **Refresh token** → `POST /api/public/v1/auth/refresh-token`, secondo `ADR-003`:
      refresh in `localStorage`, access solo in memoria, token opachi.
      Requisiti verificabili: refresh **single-flight** (due richieste che si
      scontrano con un token scaduto producono **un solo** rinnovo), **un solo**
      retry dopo il refresh, e un errore di rete che **non** cancella il token.
      FE-M1a: store in `src/features/auth/session.ts`, middleware in
      `src/lib/api/client.ts`, tutti e tre i requisiti in
      `src/features/auth/session.test.ts`
- [x] Rotte protette: chi non è autenticato viene rimandato al login — gate in
      `src/routes/_auth.tsx`, con il percorso tentato passato come `redirect` e
      **validato** contro gli open redirect (`src/features/auth/redirect.ts`).
      Il **ritorno** dopo l'accesso è chiuso da FE-M1b: test «dopo l'accesso si torna
      dove si stava andando» (`?redirect=/profile` → `/profile`) e «un redirect verso
      un'altra origin non viene seguito» (`?redirect=//evil.com` → `/`)
- [x] Un access token scaduto durante l'uso non butta fuori l'utente se il refresh
      riesce — giro 401 → refresh → retry in `src/lib/api/client.ts`, verificato in
      `src/features/auth/session.test.ts`

## Profilo

- [x] Pagina profilo → `GET /api/public/v1/profile` — `src/routes/_auth/profile.tsx`,
      query in `src/features/profile/queries.ts` con chiave dedicata (`PROFILE_QUERY_KEY`)
- [x] Modifica profilo → `PUT`, con la cache **aggiornata** dal `200` (`setQueryData`)
      invece che invalidata: la risposta porta già il profilo intero, e un refetch
      chiederebbe al backend un dato appena ricevuto. Il `409` va **sul campo email**
      (test «il 409 del salvataggio finisce sul campo email»)
- [x] I ruoli sono trattati come **array** (un utente può essere Player e Referee)
- [x] Cancellazione dell'account: conferma esplicita a due passi **in pagina** (non
      `window.confirm`), `204` → sessione chiusa e cache svuotata — test «la
      cancellazione chiede conferma, poi chiude la sessione e svuota la cache»

## Errori a UI

- [x] Ogni stato di errore ha una resa visibile: nessuna schermata vuota senza
      spiegazione, nessun errore solo in console — nelle tre pagine di FE-M1b
- [x] `4xx` con `details` → messaggio sul campo (`FormField`, legato via
      `aria-describedby`); `4xx` senza `details` → messaggio in testa al form
      (`FormAlert`); `5xx` → messaggio generico e possibilità di **ritentare**
      (il submit resta premibile, il profilo ha un bottone «Riprova»)
- [x] Errore di rete (backend spento) distinto da errore applicativo —
      `NETWORK_ERROR_MESSAGE` in `src/lib/api/errors.ts`, test «un errore di rete si
      distingue dal 401 e non svuota il form»
- [x] Error boundary di rotta, su due livelli: sul layout protetto (`errorComponent` in
      `src/routes/_auth.tsx`, test «con la rete caduta non si finisce al login») e sulla
      **radice** (FE-M1c, `src/routes/__root.tsx`), che raccoglie le rotte pubbliche e
      tutto ciò che sta fuori dal gate. Senza il secondo l'eccezione usciva dal
      `RouterProvider` — TanStack monta un boundary solo dove c'è un `errorComponent` — e
      React smontava l'albero: pagina bianca. Test «una rotta pubblica che lancia in
      render mostra il boundary, non una pagina bianca» (`src/test/root-error.test.tsx`)

## Qualità

- [x] `npm run typecheck` pulito
- [x] `npm run lint` pulito
- [x] `npm test` verde (**32 test**), con copertura di: login riuscito
      (`src/test/login-flow.test.tsx`), `401` che non rivela quale campo è sbagliato
      (stesso file), errore di validazione mostrato sul campo giusto
      (`src/test/register-flow.test.tsx`, `src/test/profile-flow.test.tsx`), rinnovo
      del token (`src/features/auth/session.test.ts`) e redirect di una rotta protetta
      (`src/test/auth-gate.test.tsx`)
- [x] Le chiamate all'API nei test sono **mockate**: nessun test che dipende da un
      backend acceso — `fetch` è sostituito con `vi.stubGlobal`, e il client e lo store
      sotto test sono quelli veri
- [~] **Flakiness osservata una volta** (11/08, 6 test su 5 file, mai ripresentata in sei
  run): ipotesi timeout jsdom sotto carico su Windows; se si ripresenta, alzare
  `testTimeout` di Vitest o rivedere i `waitFor` lunghi — **non** rieseguire finché passa

---

# Backlog — fuori da FE-M1, non ancora assegnato

Voci vere, con una motivazione per cui **non** stanno in una milestone attiva. Non sono
idee: sono cose che qualcuno ha già deciso di non fare adesso.

- [ ] **Invito all'installazione nella UI**, mostrato una sola volta e chiudibile (senza
      store, l'installazione non si scopre da sola — `ADR-001`). **Uscito da FE-M1 in
      FE-M1c**: la definizione della milestone è «la PWA **si installa** e l'auth
      funziona» — installabile, non «invita a installarsi». L'invito è UX aggiuntiva, e
      tenerlo dentro terrebbe aperta una milestone il cui criterio è già soddisfatto.
      Richiede di intercettare `beforeinstallprompt`, uno stato «già rifiutato» da
      persistere, e un punto in cui mostrarlo senza coprire il contenuto: è un pezzo di
      prodotto, non una rifinitura
- [ ] **Icona e nome corretti su Android** — verifica a mano uscita da FE-M1 l'11/08/2026:
      richiede di servire la build in rete verso un telefono, non `localhost`. Da fare
      quando ci sarà un hosting, o un giro di test mobile dedicato
- [ ] **Un reload dopo un nuovo build non serve codice vecchio** — verifica a mano uscita
      da FE-M1 l'11/08/2026: è legata al debito già registrato sull'`autoUpdate`
      silenzioso qui sotto, e si verifica al primo ciclo di deploy reale, non in locale
- [ ] Comunicare all'utente l'aggiornamento del service worker: oggi `autoUpdate`
      aggiorna in silenzio al reload (debito noto in `CLAUDE.md`)
- [ ] Propagazione del logout tra più tab (evento `storage`): `ADR-003` la classifica
      come nice-to-have, **non** requisito di FE-M1

---

# FE-M2 — Clan e Squad _(bozza)_

`[?]` **Bozza.** Il contratto però **esiste già** nello schema generato: `clans`,
`clans/{clanId}`, `clans/{clanId}/squads`, `squads/{squadId}` e le azioni di squad
(`invite`, `request`, `respond`, `leave`, `kick`, `transfer-leadership`,
`cooldown-reset`), con i tipi `Clan`, `ClanPage`, `Squad`, `MembershipEvent`.

**Il blocco dichiarato non c'è più.** L'unica dipendenza esplicita di questa bozza era
«lo schema `Squad` cambierà con M3»: con la rigenerazione dell'11/08/2026 il cambio è
arrivato ed è nel contratto committato. FE-M2 è **apribile**. Resta `[?]` perché non
l'abbiamo aperta, non perché manchi qualcosa a monte.

- [?] Creazione di un clan, invito e accettazione di membri
- [?] Creazione di una squad per gioco all'interno di un clan
- [?] Visualizzazione dello storico di membership (nel backend è una serie di eventi
  append-only, non uno stato: la UI deve mostrarlo come una cronologia)
- [?] **Lock anti-mercenari di 14 giorni**: spiegato **prima** che l'utente tenti il
  cambio, con la data in cui scade. Un errore che arriva dopo il tentativo è
  un'esperienza sbagliata
- [?] Distinzione visiva chiara tra identità (clan) e formazione (squad)
- [?] Ruoli dentro il clan: chi può invitare, chi può sciogliere — **da definire con il
  backend**
- [?] **Squad mono-piattaforma**, con un campo `platform` — **la dipendenza è chiusa**:
  con la rigenerazione post-M3-B lo schema `Squad` porta un `platform` obbligatorio
  (`PC` | `Xbox` | `PlayStation`), e lo stesso campo è obbligatorio nel corpo di
  `POST /clans/{clanId}/squads`. Lo schema è definitivo nel contratto: la UI delle squad
  nasce con la piattaforma come attributo strutturale, non come filtro aggiunto dopo

---

# FE-M3 — Tornei e bracket _(bozza)_

`[?]` **Bozza.** Dipende da **M3 del backend**, non ancora iniziata. Nel backend il
bracket e la macchina a stati del torneo sono esplicitamente segnati come mancanti.

- [?] Elenco tornei con filtri e **paginazione** nel formato di `API_CONVENTIONS.md`
  (`page`/`limit`, risposta `{ data, page, limit, total }`)
- [?] Pagina di dettaglio di un torneo, **apribile da link condiviso** senza login:
  è il fulcro del go-to-market (`ADR-001`)
- [?] Iscrizione di una squad, con il costo del biglietto mostrato **prima** di
  confermare
- [?] **Bracket**: è il componente più difficile del prodotto. Deve essere leggibile su
  un telefono (mobile-first) senza diventare uno scroll infinito
- [?] Calendario delle partite e stato in tempo reale — `[?]` polling o qualcosa di
  push: **il backend oggi non ha WebSocket né SSE**
- [?] Inserimento del risultato e upload dello screenshot (dipende anche da **M5** del
  backend)
- [?] Vista Referee per le dispute: due screenshot affiancati, desktop-first. La
  proposta dell'AI si mostra **sempre** come proposta, mai come esito
  (`PROJECT_CONTEXT.md` §5, confine 7)
- [?] Decisioni di prodotto **già prese lato backend**: le piattaforme ammesse le sceglie
  il Creator (singola o cross), e la v1 fa **single elimination**. Le rotte entravano nel
  contratto solo a **M3-B conclusa**: **sono arrivate con la rigenerazione
  dell'11/08/2026** — 11 percorsi `tournaments` (elenco pubblico, dettaglio,
  `open-registration`, `register`, `withdraw`, `start`, risultato e correzione di un
  match, `assign-referee`, `cancel`, `events`) e i tipi `Tournament`, `Bracket`,
  `TournamentPage`, `TournamentEvent`, `TournamentEventPage`. Da qui in poi c'è da
  tipizzare: nessun codice li usa ancora

---

# M4 in arrivo — non è nel contratto

Il backend sta lavorando a M4 (economia e leghe). **Oggi non è nello spec** e non deve
finire nel nostro schema generato finché non è committato lato BE. Tre cose di design da
non perdere, perché vanno decise prima di scrivere le schermate:

1. **Wallet privato, progression pubblica**: sono due regimi distinti in UI, non due
   sezioni della stessa pagina. La progression è **condivisibile** — è materiale da
   link, coerente col dettaglio torneo apribile senza login; il wallet **mai**.
2. **Il `409` insufficient-funds porterà il saldo nei `details`**: è il primo errore
   **azionabile** del contratto — non «operazione fallita» ma «ti mancano N token». Il
   pattern UI va disegnato come parente stretto dell'errore sul campo (`ApiError.detailFor`
   → `FormField`), non come un alert generico in testa.
3. **`GET /profile` si arricchirà di `points` e `league`**, e la registrazione darà un
   welcome bonus di 100 token. Nota di flusso: arriva **dopo l'auto-login** che segue il
   `201` — il primo profilo che l'utente vede è già quello con il bonus, e va mostrato
   come tale, non lasciato passare in silenzio.

---

## Domande aperte, in ordine di urgenza

1. **Design system**: componenti scritti a mano con Tailwind, o base headless
   (Radix / Base UI)? Deciderlo dopo tre schermate costa molto di più.
2. **Come si arriva in produzione**: dove viene ospitata la PWA, con quale dominio, e
   come parla con il backend (stessa origin o CORS). È il **trigger di revisione 1**
   di `ADR-003`: insieme a M4 del BE riapre la questione del refresh in cookie
   `HttpOnly`.
3. **i18n**: oggi le stringhe sono in italiano nel codice. Se servirà l'inglese, prima
   c'è meno da riscrivere.
4. **Aggiornamenti in tempo reale** per bracket e partite: il backend non ha oggi un
   canale push.
