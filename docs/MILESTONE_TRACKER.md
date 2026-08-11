# es-block-web — Milestone Tracker

**Ultimo aggiornamento:** 11/08/2026 — le due verifiche a mano sono state eseguite:
**FE-M1 è chiusa sul risultato**. L'app si installa da Chrome e si apre in finestra
propria; DevTools conferma il criterio 1 di `ADR-003` (solo il refresh token è persistito).
Nello stesso giorno il contratto è stato **rigenerato dopo M3-B** del backend: entrano le
rotte e i tipi dei tornei, e `Squad` acquista `platform`. Poi **rigenerato una seconda
volta dopo M4-A e M4-B** (ledger, punti e leghe): entrano quattro rotte — `/wallet`,
`/leaderboard`, `/players/{userId}/progression`, `/admin/ledger/adjust` — e quattro tipi
nominati. **Nessun codice le usa ancora**: sono tipi, non schermate.
Infine, **una terza rigenerazione** lo stesso giorno — il «contratto di lettura
pubblica»: clan pubblici, `GET /clans/{clanId}/squads`, `GET /players/{userId}`, e un
**breaking atteso** su `Squad.members`/`pending`, che ha rotto il typecheck in cinque
punti — esattamente come `ADR-002` vuole che un cambio di contratto si manifesti.
**FE-M2 — Clan e Squad è chiusa**, aperta e conclusa l'11/08/2026: **FE-M2a** la lettura,
**FE-M2b** la scrittura — creazione di clan e squad, e le sei azioni di membership, con
gli errori di dominio a schermo e il flusso verificato contro il backend vero. Le tre
lacune del contratto aperte da FE-M2a sono chiuse tutte e tre: il dettaglio clan elenca
le sue squad, le persone hanno un nome, e le pagine clan sono fuori dal gate.
**FE-M3 — Tornei e bracket è chiusa**: **FE-M3a** la lettura pubblica, **FE-M3b** tutte le
azioni — creazione, iscrizione col pagamento, avvio, risultati, arbitri, storico — con un
torneo vero portato dalla creazione al premio incassato contro `:3001`. Nasce qui il
**mini-wallet** (`features/wallet/`), che FE-M4 erediterà. Chiusa anche la **flakiness dei
test**, aperta dall'11/08.
**Prossima milestone: FE-M4 — Economia, punti e leghe**, in bozza e già sbloccata dal
contratto. Restano aperte verso il backend tre lacune della stessa famiglia — nessuna
ricerca utenti, nessun elenco «le mie squad», nessun nome per i partecipanti di un torneo
— e una domanda: **il ritiro rimborsa il biglietto?**
L'invito all'installazione nella UI è uscito da FE-M1 → Backlog.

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

| Milestone BE           | Stato                                               | Cosa sblocca qui                    |
| ---------------------- | --------------------------------------------------- | ----------------------------------- |
| M1 Fondamenta          | committata; spec OpenAPI 3.1                        | **FE-M1**: auth e profilo           |
| M2 Clan e Squad        | contratto clan/squad già nello spec                 | FE-M2 (bozza, ora apribile)         |
| M3 Torneo end-to-end   | **M3-B committata**: rotte e tipi tornei nello spec | FE-M3                               |
| M4 Economia e leghe    | **M4-A e M4-B nello spec**: ledger, punti e leghe   | FE-M4: wallet, classifica, carriera |
| M5 Verifica screenshot | non iniziata                                        | upload e dispute                    |
| M6 On-chain            | non iniziata                                        | claim NFT, withdraw, SIWE           |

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
- [x] **Flakiness dei test: CHIUSA** l'11/08 durante FE-M3b, ed era il sospetto giusto.
      Caratterizzata in FE-M2a (10–16 test su 52, sparsi, con l'app che non montava affatto) e
      attribuita al plugin `tanstackRouter`, che rigenera `src/routeTree.gen.ts` a ogni avvio:
      con i worker di Vitest in parallelo che lo importano nello stesso momento, alcuni ne
      leggevano una versione **a metà**. Aggiungere una rotta nuova in FE-M3b l'ha resa netta e
      riproducibile — **rosso stabile in parallelo, verde con
      `--poolOptions.threads.singleThread`** — cioè finalmente misurabile invece che
      intermittente.
      **Fix:** il generatore **non gira sotto Vitest** (`process.env.VITEST` in
      `vite.config.ts`). Non toglie niente ai test: `routeTree.gen.ts` è committato, lo
      rigenerano `typecheck`, `build` e il dev server, e contiene solo import statici — nessun
      modulo virtuale che richieda il plugin a runtime. Un test su un route tree stantio
      fallisce, ed è il comportamento giusto: vuol dire che qualcuno ha aggiunto una rotta
      senza rigenerare.
      **Verificato:** tre esecuzioni consecutive 127/127, e anche la catena `test` → `build` →
      `test` che era il trigger storico. Il `testTimeout` a 20 s resta: serviva a un altro
      problema (messaggi di timeout fuorvianti) e non fa danno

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

# FE-M2 — Clan e Squad ✅

**Obiettivo in una riga:** un utente trova un clan, ne apre la scheda, guarda una squad
con la sua formazione e le richieste in attesa, e — con FE-M2b — entra, invita, esce.

Aperta l'11/08/2026, divisa in due: **FE-M2a** è la lettura ed è chiusa, **FE-M2b** è la
scrittura e non è iniziata. La divisione non è di comodo: la lettura si è potuta chiudere
contro il contratto che c'è, la scrittura ha bisogno di decisioni che non sono state
prese.

## Principi ratificati (valgono per M2a e M2b)

- **La UI mostra le regole di dominio, non le replica.** Chi può entrare, chi può
  invitare, se un cooldown è scaduto: decide il backend. Il client non ricalcola un
  `canJoin` in locale — al massimo spiega **prima** ciò che il backend rifiuterà **dopo**,
  che è un'altra cosa. Una regola duplicata a schermo diverge il giorno che cambia da una
  parte sola, e diverge in silenzio.
- **Piattaforma: filtro suggerito, mai vincolo client.** È un attributo strutturale della
  squad (`ADR-006` D5) e decide l'eligibilità ai tornei, ma non è il frontend a impedire
  un'azione per piattaforma.

## Limite noto, dichiarato

**Niente real-time.** I `pending` — inviti e richieste — si aggiornano al refetch, non da
soli: il backend non ha né WebSocket né SSE. Una richiesta arrivata mentre la pagina è
aperta si vede al giro dopo. Va detto nel disegno di FE-M2b, non scoperto dall'utente.

## Dipendenze aperte verso il backend

Tre cose che il contratto non offriva, trovate aprendo FE-M2a e girate al backend.
**Il backend le ha chiuse tutte e tre** con la rigenerazione del «contratto di lettura
pubblica» dell'11/08/2026, che ha portato con sé un **breaking atteso** su `Squad`.

- [x] **Le squad di un clan sono ottenibili** — `GET /clans/{clanId}/squads`, pubblica e
      paginata, con `SquadSummary` (`id`, `name`, `game`, `platform`, `membersCount`).
      Chiuso meglio di come era stato chiesto: la preferenza dichiarata era «anche non
      paginata», ed è arrivata paginata. La sezione «Squad» è nel dettaglio clan
- [x] **Gli id di persona si risolvono in nomi** — `Squad.members` e `Squad.pending`
      portano ora `{ userId, username? }`, e `GET /players/{userId}` (`PlayerCard`,
      pubblica) dà nome, avatar, punti, lega e numero di trofei. **Chiuso nel
      contratto**, non ancora del tutto a schermo: vedi la voce aperta qui sotto.
      `Clan.ownerId` resta un id, perché `Clan` non è cambiato
- [x] **Visibilità di elenco e dettaglio clan: decisa** — sono **pubblici**
      (`security: []`), e le pagine sono uscite da `_auth/`. **Il dettaglio squad resta
      protetto, per scelta**: `SquadSummary` dice quante persone, `Squad` dice quali, e
      una vetrina non ha lo stesso regime di un elenco di persone. Gli URL non sono
      cambiati, come previsto
- [ ] **Pagina player card `/players/$userId`** — la rotta e il tipo ci sono, la pagina
      no. Si decide **con FE-M2b o FE-M4**: è il primo posto dove punti e lega di
      qualcun altro diventano visibili, quindi va disegnata insieme alle pagine della
      progression, non prima
- [x] **`ApiErrorDetail` allineato al contratto** (FE-M2b): `path` e `message` sono ora
      opzionali. Una voce di `details` non è per forza un campo rifiutato — il `409` di
      cooldown ne porta una con `cooldownUntil`, quello dei fondi con `balance` — e
      `detailFor` restituisce `undefined` per entrambe, lasciando il messaggio in testa
- [ ] **Manca una ricerca utenti per invitare.** `POST /squads/{id}/invite` vuole un
      `playerId` di 24 esadecimali, e nessuna rotta permette di trovare una persona per
      nome: `GET /players/{userId}` risolve un id, non lo cerca. Il form accetta l'id
      **incollato** e lo dichiara nell'aiuto del campo, ma invitare qualcuno oggi
      significa farsi mandare il proprio id da lui. Preferenza dichiarata: una
      `GET /players?username=…`, anche solo per corrispondenza esatta

---

## FE-M2a — Lettura di clan e squad ✅

Chiusa l'11/08/2026, e **riaperta lo stesso giorno** per recepire il contratto di lettura
pubblica: le pagine clan sono uscite dal gate, il dettaglio clan ha la sua sezione
«Squad», e `Squad.members`/`pending` hanno cambiato forma. Il dettaglio squad resta sotto
`_auth/` — ora per scelta, non più per necessità.

- [x] **Elenco dei clan** paginato → `GET /clans` — `src/routes/clans/index.tsx`.
      Nessuna casella di ricerca: il contratto accetta **solo** `page` e `limit`, e una
      ricerca che filtrasse la sola pagina corrente sarebbe una bugia
- [x] **Paginazione nella URL**, non in uno stato locale: `/clans?page=3` è linkabile e
      sopravvive al ricaricamento. `validateSearch` **normalizza prima di chiamare**
      (intero ≥ 1, altrimenti 1) — il contratto risponde `400` a `page` fuori intervallo
      invece di correggerlo (`API_CONVENTIONS.md` §2), e un indirizzo scritto a mano non
      deve produrre un errore a schermo. Test: `?page=0` → richiesta con `page=1`
- [x] Oltre l'ultima pagina si offre **il rientro alla prima**, non un errore grezzo
- [x] `src/components/Pagination.tsx` riusabile: precedente/successiva, «Pagina X di Y»,
      bordi **disabilitati** (non nascosti: un controllo che sparisce sposta gli altri
      sotto il dito), bersagli `min-h-11`, `aria-live` sull'indicatore
- [x] `keepPreviousData` sul cambio pagina: la lista non lampeggia
- [x] Stato vuoto **disegnato**, e distinto: «nessun clan ancora» non è «questa pagina non
      esiste»
- [x] **Dettaglio clan** → `GET /clans/{clanId}` — `src/routes/clans/$clanId.tsx`.
      `400` e `404` restano distinti a schermo (il backend li separa di proposito), e su
      un `404` **non** si offre di riprovare: non cambia esito
- [x] **Sezione «Squad» nel dettaglio clan** → `GET /clans/{clanId}/squads`: nome, badge
      gioco e piattaforma, quante persone, link al dettaglio. Paginata, ma la
      paginazione **compare solo se c'è più di una pagina** — un controllo interamente
      disabilitato sotto tre righe è arredamento. La pagina della sezione sta in uno
      **stato locale**, non nell'URL: è l'unico posto del progetto che si discosta dalla
      regola dell'elenco clan, e la ragione è che lì l'indirizzo _è_ la lista, qui
      identifica il clan. Un errore della sezione **non** si porta via il clan sopra
- [x] **Le pagine clan sono uscite dal gate**, elenco e dettaglio: le rotte sono
      pubbliche nel contratto. **Gli URL non sono cambiati** — verificato sul
      `routeTree.gen.ts`: `fullPath` resta `/clans/` e `/clans/$clanId`
- [x] **Dettaglio squad**, sola lettura → `GET /squads/{squadId}` —
      `src/routes/_auth/squads/$squadId.tsx`: nome, clan come link, gioco e **piattaforma**
      come badge sui token semantici, leader marcato **dentro** la formazione (`members`
      lo include già, `ADR-005` D1), squad sciolta dichiarata
- [x] **`pending` reso a doppio verso**: «Inviti» e «Richieste» in due sezioni separate e
      nominate. L'invito parte dalla squad, la richiesta dalla persona: un elenco unico
      costringerebbe a leggere il tipo riga per riga
- [x] Nessun bottone di azione sulla pagina squad, nemmeno disabilitato — un controllo
      che non fa nulla è una promessa che la pagina non può mantenere. Una riga dice che
      le azioni sono FE-M2b (verificato da un test: zero `button` nella pagina)
- [x] `src/features/clans/queries.ts` — un file per il dominio (clan e squad stanno
      insieme anche nel backend), **chiavi di cache scritte per esteso e gerarchiche**
      (`['clans']` → `['clans','list']` → `['clans','detail',id]`), come vuole `ADR-002`
- [x] `cooldownUntilFrom()` in `src/lib/api/errors.ts`: la data di sblocco del lock
      anti-mercenari, estratta dai `details` del `409`. Ingresso non fidato, `null` per
      tutto ciò che non è una data leggibile, **mai un'eccezione** — il caso insidioso è
      `new Date('garbage')`, che non lancia ma produce un `Invalid Date`
- [x] `src/features/clans/README.md` con intento, rotte usate e decisioni rimandate
- [x] **`username` con ripiego sull'id** — `displayName()` in `queries.ts`: il contratto
      lo dà **opzionale**, e il backend lo omette invece di inventarlo quando non risolve
      il profilo. Una stringa vuota conta come assente: renderebbe una riga senza testo,
      cioè una persona invisibile in un elenco di persone. Il **leader** si marca
      incrociando `leaderId` con gli `userId` di `members` — il nome vive lì, e il
      contratto non lo duplica
- [x] **25 test** (57 in totale, da 32): paginazione e suoi bordi, normalizzazione di
      `?page=0`, oltre-fine, stato vuoto, `404` del dettaglio, sezioni pending separate,
      i cinque casi di `cooldownUntil`, il ripiego sull'id di chi non ha `username`, la
      sezione squad (righe, vuoto, errore isolato, paginazione che non compare), e il
      **confine**: i clan si vedono senza sessione e **senza tentare un rinnovo**, il
      dettaglio squad no
- [x] Link «Sfoglia i clan» dalla home. `AppShell` **non** è stato toccato: la barra di
      navigazione è un pezzo di prodotto, non una riga da aggiungere di straforo

**Non consegnato, e perché:** la pagina player card `/players/$userId` — la rotta e il
tipo ci sono, ma è il primo posto dove punti e lega di qualcun altro diventano visibili,
e si disegna con le pagine della progression (FE-M2b o FE-M4). `Clan.ownerId` resta un id
a schermo: `Clan` non è cambiato, e nel dettaglio clan non c'è uno `username` da mostrare
al suo posto.

## FE-M2b — Scrittura ✅

Chiusa l'11/08/2026, verificata anche **contro `:3001`** e non solo sui mock.

**Tre principi, applicati ovunque:**

1. **Il ruolo si deriva dai fatti del dato** — `leaderId`, `members`, `pending`,
   `ownerId` — e le **regole** restano al backend. La UI non nasconde un'azione perché
   sospetta che verrà rifiutata: la mostra, e rende leggibile il rifiuto. Chi è fuori
   vede «chiedi di entrare» anche se è in cooldown, perché il cooldown il client non lo
   conosce e un bottone assente non spiega niente.
2. **Mutation pessimistiche, nessun optimistic update.** A successo si invalida, a
   errore si mostra. Indovinare l'esito di regole che non si conoscono significa
   mostrare per un istante uno stato che il backend sta per rifiutare.
3. **Conferma a due passi solo dove serve**: espulsione, uscita, passaggio di
   leadership. Invito, richiesta e risposta partono al click — nessuna delle tre è
   irreversibile, e una domanda in più su un gesto che si ripete è solo un ostacolo.

- [x] Creazione di un clan → `POST /clans` — `src/routes/_auth/clans/new.tsx`.
      **Convive con `/clans` pubblica**: `_auth` è pathless e un segmento statico batte
      uno parametrico, quindi `/clans/new` non finisce dentro `/clans/$clanId`. Il link
      «Crea un clan» compare nell'elenco **solo con la sessione**
- [x] Creazione di una squad nel clan → `POST /clans/{clanId}/squads`, con `game` e
      `platform` da tendina sulle enum del contratto. Il form vive **nel dettaglio
      clan** e solo per il proprietario (`profile.id === ownerId`): da chiunque altro, e
      da anonimo, la sezione **non esiste** — non un form disabilitato
- [x] Invito → `POST /squads/{squadId}/invite`, **per id incollato** (vedi la dipendenza
      aperta: una ricerca utenti non c'è)
- [x] Richiesta di ingresso → `POST /squads/{squadId}/request`
- [x] Accettazione e rifiuto → `POST /squads/{squadId}/respond`. Chi può rispondere a
      cosa lo dice il contratto: un invito l'invitato, una richiesta il leader
- [x] Uscita → `.../leave`; espulsione → `.../kick`; passaggio di leadership →
      `.../transfer-leadership`, con il nuovo leader scelto fra i membri.
      **L'uscita è offerta a ogni membro, leader compreso**, ed è una deviazione
      consapevole dalla lettera del piano: che un leader debba prima trasferire è una
      regola del backend, e nasconderla lascerebbe senza strada anche il leader
      **ultimo membro**, che uscendo scioglie la squad legittimamente
- [x] **Errori di dominio a UI.** Il `409` di cooldown si legge come una **data**:
      «Potrai entrare di nuovo dal 25 agosto 2026». Due cose scoperte contro il backend
      vero e fissate in un test: il `message` del backend contiene la data in **ISO** —
      che a schermo non deve comparire — e il `detail` **nomina `/playerId`**, quindi
      senza precauzioni sarebbe finito sotto la casella dell'invito, perdendo la data.
      Quando c'è una data, la data vince. Gli errori stanno **accanto all'azione**, mai
      in cima alla pagina
- [x] Invalidazione dopo ogni scrittura, sulle chiavi esistenti: crea clan →
      `clanKeys.lists`; crea squad → `clanKeys.detail` (la lista squad è annidata lì
      sotto e si rinfresca da sé); ogni azione di membership → **`squadKeys.detail` e
      `clanKeys.detail`**, perché `membersCount` vive nella lista del clan e
      l'annidamento non copre in quella direzione
- [x] `ApiErrorDetail` allineato al contratto (`path` e `message` opzionali)
- [x] **21 test nuovi** (78 in totale, da 57)
- [ ] Visualizzazione dello storico di membership (nel backend è una serie di eventi
      append-only, non uno stato: la UI deve mostrarlo come una cronologia)
- [ ] Distinzione visiva chiara tra identità (clan) e formazione (squad)
- [ ] Ruoli dentro il clan: chi può invitare, chi può sciogliere — **da definire con il
      backend**

**Verificato contro `:3001`** — e questo chiude il problema aperto dal task precedente,
«`pending` non verificato con dati reali»: la richiesta di un secondo utente **compare**
nella pagina del leader, con lo `username` risolto dal backend. Poi accettazione →
`membersCount` da 1 a 2 nella lista pubblica del clan; uscita → di nuovo 1; rientro
immediato → **`409` con `cooldownUntil`**, cioè il lock di 14 giorni che morde davvero.

**Non consegnato, e perché:** lo scioglimento esplicito di una squad (il contratto non ha
una rotta: si scioglie uscendo come ultimo membro), e la modifica o cancellazione di un
clan — `PUT` e `DELETE /clans/{clanId}` esistono nel contratto ma non erano in questo
task, e la cancellazione di un clan con squad dentro è una decisione di prodotto che
nessuno ha preso.

---

# FE-M3 — Tornei e bracket ✅

Aperta e chiusa l'11/08/2026, divisa in due: **FE-M3a** la lettura pubblica, **FE-M3b** le
azioni. La divisione segue il confine del contratto:
tutto ciò che si legge senza token sta in M3a, tutto ciò che richiede un ruolo in M3b.

**Decisioni di prodotto già prese lato backend**, da non reinventare: le piattaforme
ammesse le sceglie il Creator (singola o cross), e la v1 fa **single elimination**.

## FE-M3a — Lettura pubblica ✅

- [x] **Elenco dei tornei** paginato → `GET /tournaments` —
      `src/routes/tournaments/index.tsx`, pubblica. Righe con nome, gioco, piattaforme,
      stato, prezzo e montepremi
- [x] **Filtri `status` e `game` nell'indirizzo**, che è il punto della pagina:
      `/tournaments?status=registration&game=valorant` è il link che si incolla in chat.
      Sono i **soli** due che il contratto accetta — niente ricerca per nome, che
      filtrerebbe la sola pagina corrente. Cambiare filtro riporta a pagina 1
- [x] **Doppia normalizzazione dei filtri**, e serve davvero: **TanStack Router conserva
      i parametri sconosciuti** nella search invece di sostituirla con ciò che
      `validateSearch` restituisce, quindi `?status=pippo` arrivava fino alla query — e
      il backend risponde **`400`**, verificato. Si normalizza anche al punto d'uso; i
      valori ignoti restano nell'URL ma non superano il confine verso l'API
- [x] **Etichette italiane per gli enum**: «Iscrizioni aperte», non `registration`;
      «Il vincitore prende tutto», non `winner_takes_all`. Sono `Record` sull'unione,
      quindi esaustivi per costruzione: un valore nuovo nel contratto rompe il typecheck
      invece di comparire grezzo a schermo
- [x] **`ticketPrice: 0` è «Gratuito»**, non «0 token»: il contratto dice che un torneo
      gratuito non muove denaro (`ADR-007` D6)
- [x] **Dettaglio del torneo** → `GET /tournaments/{id}` —
      `src/routes/tournaments/$tournamentId.tsx`, pubblica, con `400` e `404` distinti e
      nessun «Riprova» sul `404`. Iscritti con conteggio su `maxParticipants`
- [x] **Il tabellone** — `src/features/tournaments/Bracket.tsx`, componente **puro**
      (nessun fetch), con la logica di disposizione in `bracket-layout.ts`.
      Mobile-first: colonne con scroll-snap che **partono dal round corrente** — il primo
      con un match non `completed` — perché chi apre dal telefono vuole sapere dove
      siamo, non ripercorrere la storia. Nomi dei turni derivati dalla **distanza dalla
      fine** (l'ultimo è la finale, qualunque numero abbia). **Bye** al primo turno reso
      come «riposo», non come un match con uno slot vuoto. Stati **non** affidati al solo
      colore: il vincitore ha peso, bordo e la parola «vincitore» per i lettori di schermo
- [x] Link «Guarda i tornei» dalla home, accanto ai clan
- [x] `src/lib/pagination.ts`: `FIRST_PAGE`, `pageCount` e `normalizePage` escono da
      `features/clans` ora che a paginare sono due domini. `features/clans/queries` li
      ri-esporta, così le pagine dei clan non cambiano un import
- [x] **26 test nuovi** (105 in totale, da 79)

**Verifica del tabellone su dati veri: fatta in FE-M3b.** Restava aperta perché nel db non
c'era nessun torneo `in_progress` e il multi-round era provato solo su scenari sintetici.
In FE-M3b è stato costruito un torneo vero a quattro squad su `:3001`, e il suo bracket —
appena avviato, e con una semifinale decisa — è entrato come **fixture letterale** nei test
del componente: due colonne, «Semifinali» e «Finale» derivate dalla distanza dalla fine, il
turno corrente che resta il primo finché l'altra semifinale non è chiusa, il vincitore che
compare già in finale con l'avversario «da definire». Quello che **non** è stato osservato
con gli occhi su un browser è lo scorrimento fisico su un telefono: la logica di partenza è
verificata sui dati che il browser riceverebbe, il gesto no.

**Rinuncia dichiarata: niente linee di connessione fra le colonne del tabellone.**
Disegnarle in SVG significa misurare le posizioni dopo il layout e ridisegnare a ogni
scroll e ridimensionamento, per un'informazione che l'adiacenza e l'ordine già danno.
Si riapre con l'identità visiva, non prima.

## Dipendenza aperta verso il backend

- [ ] **I partecipanti di un torneo pubblico meritano il nome nella risposta.**
      `participants[].squadId` e i nodi del bracket (`squadA`, `squadB`, `winner`) portano
      **solo id** — verificato sullo spec **e** su una risposta vera di `:3001`, dove
      l'unico `name` è quello del torneo. E dal client non si rimedia: `GET /squads/{id}`
      è autenticata, quindi su una pagina pubblica non c'è modo di risolverli. Oggi si
      mostra `…aa1111` con l'id intero nel `title`. **Preferenza dichiarata**: il nome
      denormalizzato dentro `participants[]` e nei nodi del bracket, nello stesso stile in
      cui `Squad.members` ha ricevuto `username`. È il difetto più visibile di una pagina
      nata per essere condivisa: un tabellone di codici esadecimali non si manda a nessuno

## FE-M3b — Azioni ✅

Chiusa l'11/08/2026, verificata **contro `:3001` in due atti**: un torneo a pagamento
creato, aperto, riempito, avviato e portato a conclusione con il premio incassato davvero.

- [x] Creazione di un torneo → `POST /tournaments` —
      `src/routes/_auth/tournaments/new.tsx`, con `allowedPlatforms` a multi-selezione e
      le etichette comprensibili di M3a. `/tournaments/new` convive con
      `/tournaments/$tournamentId`: `_auth` è pathless e il segmento statico vince
- [x] Apertura delle iscrizioni (un click: non muove denaro e si annulla annullando il
      torneo) e annullamento (conferma a due passi)
- [x] **Iscrizione** → `.../register`, con **prezzo e saldo insieme** nella conferma. Il
      bottone **non** si disabilita se il saldo sembra insufficiente: a decidere è il
      backend, e un conto fatto qui può essere vecchio di un minuto. Ritiro →
      `.../withdraw`, con conferma
- [x] **Il `409` di fondi insufficienti dice quanto manca**: «ti mancano 15 token:
      l'iscrizione ne costa 25 e il tuo saldo è 10», calcolato sui numeri del backend
      (`details[].balance`). Parente stretto del cooldown-con-data di FE-M2b
- [x] Avvio → `.../start`, conferma a due passi: genera il tabellone e non si torna indietro
- [x] Risultato e correzione → `.../matches/{matchRef}/result` e `.../correct`, con
      **`matchRef` = `round-matchIndex`** (verificato: `1-0`). Testi di conferma distinti.
      Le azioni stanno **sotto** il tabellone: `Bracket` resta puro
- [x] Assegnazione arbitri → `.../assign-referee`. **Dal primo arbitro il creatore non
      registra più** e riceve `403` anche sui propri tornei: il comando sparisce, ed è un
      fatto (`refereeIds.length`), non una regola indovinata. La conseguenza è scritta nel
      form, prima di assegnare
- [x] **Storico eventi** con etichette italiane; **`payout_anomaly`** reso come alert in
      tono `danger` **senza azioni**. Visibile solo a creatore e arbitri, e il `403` resta
      gestito con un messaggio sobrio — la deduzione è del client, il backend è l'unico a
      decidere (un Admin, per esempio, il client non lo riconosce)
- [x] **Mini-wallet** (`features/wallet/`): `useWallet`, `<Balance />`, e il saldo riletto
      dopo iscrizione, ritiro e annullamento. Nessuna pagina wallet: è FE-M4
- [x] **22 test nuovi** (127 in totale, da 105)
- [ ] Upload dello screenshot e vista Referee per le dispute: dipendono da **M5** del
      backend. La proposta dell'AI si mostra **sempre** come proposta, mai come esito
      (`PROJECT_CONTEXT.md` §5, confine 7)
- [ ] Calendario e stato in tempo reale — `[?]` polling o push: **il backend non ha né
      WebSocket né SSE**

### Due cose che il contratto non dice — aperte verso il backend

- [ ] **Con quale squad ci si iscrive?** `register` vuole uno `squadId` e non esiste
      nessuna rotta «le mie squad»: né un filtro su `/squads`, né un elenco nel profilo.
      Il campo accetta l'id incollato e lo dichiara. **Preferenza**: una lettura delle
      squad di cui si è leader, o l'embedding nel profilo. È la stessa famiglia della
      ricerca utenti mancante per invitare e per assegnare un arbitro
- [ ] **Il ritiro rimborsa il biglietto?** Il contratto **tace**: `ticket_refund` esiste
      fra i tipi di `LedgerTransaction`, quindi il rimborso è un concetto del ledger, ma
      nessuna descrizione lo lega a `withdraw` o a `cancel`. Le conferme quindi **non
      promettono e non negano** — rimandano all'assistenza. Da chiudere con una riga di
      descrizione nel contratto, in un senso o nell'altro

### `prizePool` su un torneo concluso: risposta

La domanda aperta in FE-M3a («montepremi 0 su un torneo completato con biglietto da 25»)
**non era un bug**: `prizePool` è la proiezione dell'**escrow**, e quando la finale si
decide il backend paga e l'escrow si svuota. Verificato: montepremi 20 → `prize_payout` di
**18** al vincitore, **2** di fee alla piattaforma, `prizePool` a `0`. La pagina non scrive
più «Montepremi: 0 token» sotto un torneo concluso — direbbe che non c'era niente in palio:
scrive «Assegnato ai vincitori». L'importo esatto sta nell'evento `completed`, che è
riservato, e non si inventa.

---

# FE-M4 — Economia, punti e leghe _(bozza)_

`[?]` **Bozza.** M4 **è nel contratto** dalla rigenerazione dell'11/08/2026 (M4-A ledger
e M4-B punti e leghe, insieme): i tipi ci sono, le pagine no. Nessun codice usa ancora
queste rotte, e la milestone attiva resta FE-M2.

## Cosa è entrato nel contratto

| Rotta                               | Regime             | Tipo                             |
| ----------------------------------- | ------------------ | -------------------------------- |
| `GET /wallet`                       | autenticata        | `Wallet` (+ `LedgerTransaction`) |
| `GET /leaderboard`                  | **pubblica**       | `LeaderboardPage`                |
| `GET /players/{userId}/progression` | **pubblica**       | `Progression`                    |
| `POST /admin/ledger/adjust`         | autenticata, Admin | —                                |

Inoltre: `Tournament` acquista `ticketPrice`, `prizeScheme`
(`winner_takes_all` \| `split_70_30`) e `prizePool`, tutti **obbligatori**; `UserProfile`
acquista `points` e `league`, **opzionali**; `ErrorResponse.details` acquista `balance`.

## Decisioni di prodotto registrate

Prese lato backend, e da rispettare nel disegno delle pagine:

- **Welcome bonus di 100 token** alla registrazione (`welcome_bonus` nel ledger).
- **Il biglietto lo paga il leader** della squad, come è lui a iscriverla: l'iscrizione
  impegna la squad (`ADR-005` D6, confermato dal contratto su `register`).
- **Il premio va al leader**, non diviso fra i membri.
- **I punti vanno a TUTTI i membri**, non al solo leader. È l'asimmetria che regge la
  distinzione fra i due regimi: il denaro segue la responsabilità, il merito segue la
  partecipazione. Una UI che le confondesse racconterebbe una regola sbagliata.
- **Leghe `bronze` / `silver` / `gold`**, con soglie **0 / 1000 / 5000** punti.
  _Le soglie non compaiono nello spec_ — il contratto espone la lega, non la regola che la
  produce: a schermo si usa `pointsToNextLeague`, che il backend calcola, e non si
  ricalcola la soglia lato client.
- **Trofei solo al 1° posto**, e **immutabili**: un trofeo non si toglie (`ADR-008` D6).

## Le tre note di design, ancora valide

1. **Wallet privato, progression pubblica**: sono due regimi distinti in UI, non due
   sezioni della stessa pagina. La progression è **il palmarès** — condivisibile,
   materiale da link, coerente col dettaglio torneo apribile senza login; il wallet
   **mai**. Il contratto lo dice esplicitamente: «quanto hai vinto è pubblico, quanto
   **hai** non lo è». Verificato sui tipi generati: `Progression` non contiene né saldo
   né transazioni.
2. **Il `409` insufficient-funds porta il saldo nei `details`** — ora è nel contratto
   (`ErrorResponse.details[].balance`). È il primo errore **azionabile**: non «operazione
   fallita» ma «ti mancano N token». Il pattern UI va disegnato come parente stretto
   dell'errore sul campo (`ApiError.detailFor` → `FormField`), non come un alert generico
   in testa.
3. **`GET /profile` si è arricchito di `points` e `league`**, e la registrazione dà il
   welcome bonus. Nota di flusso: arriva **dopo l'auto-login** che segue il `201` — il
   primo profilo che l'utente vede è già quello con il bonus, e va mostrato come tale,
   non lasciato passare in silenzio.

## Pagine da progettare

- [?] **Wallet**: saldo e movimenti paginati. Di ogni transazione il contratto dà **solo
  l'effetto sul proprio conto** (`amount` positivo accredita, negativo addebita): nessuna
  controparte, quindi nessuna colonna «da / a» da inventare
- [?] **Classifica** pubblica e paginata — `page`/`limit`, ordine stabile a parità di
  punti. Punti **globali** in v1, non per gioco: nessun filtro per gioco da promettere
- [?] **Carriera di un giocatore** (`/players/{userId}/progression`), pubblica: punti,
  lega, `pointsToNextLeague`, trofei, eventi recenti. Attenzione a
  `pointsToNextLeague: 0`, che vale **anche per chi è già in `gold`**: lì non è «manca
  poco», è «non c'è un dopo» — due stati diversi che il numero non distingue
- [?] Il **costo del biglietto prima di confermare** l'iscrizione è già una voce di FE-M3
  e resta lì: qui si aggiunge solo che `ticketPrice: 0` va reso come **gratuito**, non
  come «0 token», e che a pagare è il leader
- [?] **La pagina profilo esistente** (`src/routes/_auth/profile.tsx`) oggi non mostra
  `points` e `league`, che sono ora nel tipo e opzionali. Se mostrarli lì o rimandare
  alla carriera è una decisione da prendere **insieme** alle pagine qui sopra, non
  di straforo: sono opzionali nel contratto, quindi la UI deve reggere la loro assenza
- [?] Fuori o dentro il gate: la classifica e la carriera sono **pubbliche nel contratto**,
  e sono le prime rotte per cui la scelta di visibilità non dipende più dal backend.
  Si lega alla decisione ancora aperta su elenco e dettaglio clan

---

## Domande aperte, in ordine di urgenza

1. **Design system**: componenti scritti a mano con Tailwind, o base headless
   (Radix / Base UI)? Deciderlo dopo tre schermate costa molto di più.
2. **Come si arriva in produzione**: dove viene ospitata la PWA, con quale dominio, e
   come parla con il backend (stessa origin o CORS). È il **trigger di revisione 1**
   di `ADR-003`: insieme a M4 del BE riapre la questione del refresh in cookie
   `HttpOnly`.
   **Vincolo dal backend, registrato l'11/08/2026:** nessun ambiente con **dati reali**
   finché mancano la **verifica dell'email** e l'**anti multi-accounting**. Con un welcome
   bonus di 100 token per registrazione, un'iscrizione senza verifica è una zecca aperta.
   Non blocca un ambiente di prova con dati finti — blocca il primo che conti qualcosa.
3. **i18n**: oggi le stringhe sono in italiano nel codice. Se servirà l'inglese, prima
   c'è meno da riscrivere.
4. **Aggiornamenti in tempo reale** per bracket e partite: il backend non ha oggi un
   canale push.
