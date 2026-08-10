# es-block-web — Milestone Tracker

**Ultimo aggiornamento:** 10/08/2026 — contratto API rigenerato dallo spec reale, **nulla committato**
**Milestone attiva:** nessuna. La prossima da aprire è **FE-M1**.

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

| Milestone BE           | Stato                               | Cosa sblocca qui              |
| ---------------------- | ----------------------------------- | ----------------------------- |
| M1 Fondamenta          | committata; spec OpenAPI 3.1        | **FE-M1**: auth e profilo     |
| M2 Clan e Squad        | contratto clan/squad già nello spec | FE-M2 (resta bozza)           |
| M3 Torneo end-to-end   | non iniziata                        | FE-M3                         |
| M4 Economia e leghe    | non iniziata                        | saldo, biglietti, classifiche |
| M5 Verifica screenshot | non iniziata                        | upload e dispute              |
| M6 On-chain            | non iniziata                        | claim NFT, withdraw, SIWE     |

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

- [ ] Chrome propone l'installazione da `npm run preview` servito su `localhost`
- [ ] L'app installata si apre in finestra propria, senza barra del browser
- [ ] Icona e nome corretti su Android e su desktop
- [ ] Un invito all'installazione nella UI, mostrato una sola volta e chiudibile
      (senza store, l'installazione non si scopre da sola — `ADR-001`)
- [ ] Verificato che un reload dopo un deploy non serva codice vecchio

## Auth contro l'API vera

- [ ] Pagina **registrazione** → `POST /api/public/v1/auth/register` (solo `username`,
      `email`, `password`), con gli errori di validazione mostrati **sul campo** che li
      ha causati (via `ApiError.detailFor`)
- [ ] Il `201` di register **non porta token**: dopo la registrazione il client esegue
      `login` da solo. Un register che lascia l'utente fuori è la voce non chiusa
- [ ] Pagina **login** → `POST /api/public/v1/auth/login`. Il `401` mostra il messaggio
      unico del backend: la UI **non** distingue email inesistente da password sbagliata
      (`ADR-002` del backend, D4)
- [~] **Logout**: token cancellati in locale — `logout()` in
  `src/features/auth/session.ts` (FE-M1a). **Manca** lo svuotamento della cache di
  TanStack Query, che resta una decisione aperta.
  Fino a M4 del BE **non è opponibile al server** (`ADR-003`)
- [x] **Refresh token** → `POST /api/public/v1/auth/refresh-token`, secondo `ADR-003`:
      refresh in `localStorage`, access solo in memoria, token opachi.
      Requisiti verificabili: refresh **single-flight** (due richieste che si
      scontrano con un token scaduto producono **un solo** rinnovo), **un solo**
      retry dopo il refresh, e un errore di rete che **non** cancella il token.
      FE-M1a: store in `src/features/auth/session.ts`, middleware in
      `src/lib/api/client.ts`, tutti e tre i requisiti in
      `src/features/auth/session.test.ts`
- [~] Rotte protette: chi non è autenticato viene rimandato al login — gate in
  `src/routes/_auth.tsx`, con il percorso tentato passato come `redirect` e
  **validato** contro gli open redirect (`src/features/auth/redirect.ts`).
  Il **ritorno** effettivo dopo l'accesso si chiude con il form, in FE-M1b
- [x] Un access token scaduto durante l'uso non butta fuori l'utente se il refresh
      riesce — giro 401 → refresh → retry in `src/lib/api/client.ts`, verificato in
      `src/features/auth/session.test.ts`

## Profilo

- [ ] Pagina profilo → `GET /api/public/v1/profile`
- [ ] Modifica profilo → `PUT`, con la cache invalidata dopo il salvataggio
- [ ] I ruoli sono trattati come **array** (un utente può essere Player e Referee)

## Errori a UI

- [ ] Ogni stato di errore ha una resa visibile: nessuna schermata vuota senza
      spiegazione, nessun errore solo in console
- [ ] `4xx` con `details` → messaggio sul campo; `4xx` senza `details` → messaggio in
      testa al form; `5xx` → messaggio generico e possibilità di **ritentare**
- [ ] Errore di rete (backend spento) distinto da errore applicativo
- [ ] Error boundary di rotta: un'eccezione in un componente non produce pagina bianca

## Qualità

- [x] `npm run typecheck` pulito
- [x] `npm run lint` pulito
- [~] `npm test` verde, con copertura di: login riuscito, `401` che non rivela quale
  campo è sbagliato, errore di validazione mostrato sul campo giusto, rinnovo del
  token, redirect di una rotta protetta. FE-M1a copre **rinnovo del token** e
  **redirect di una rotta protetta**; le tre voci di form arrivano con FE-M1b
- [x] Le chiamate all'API nei test sono **mockate**: nessun test che dipende da un
      backend acceso — `fetch` è sostituito con `vi.stubGlobal`, e il client e lo store
      sotto test sono quelli veri

---

# FE-M2 — Clan e Squad _(bozza)_

`[?]` **Bozza.** Il contratto però **esiste già** nello schema generato: `clans`,
`clans/{clanId}`, `clans/{clanId}/squads`, `squads/{squadId}` e le azioni di squad
(`invite`, `request`, `respond`, `leave`, `kick`, `transfer-leadership`,
`cooldown-reset`), con i tipi `Clan`, `ClanPage`, `Squad`, `MembershipEvent`. Resta
una bozza `[?]` **dipendente dal BE**: FE-M1 viene prima, e finché M2 del backend non
è chiusa queste voci sono un'intenzione, non un piano.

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
- [?] **Squad mono-piattaforma**, con un campo `platform` — decisione già presa dal
  backend per la sua M3: lo schema `Squad` cambierà, e la UI delle squad nasce con la
  piattaforma come attributo strutturale, non come filtro aggiunto dopo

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
  il Creator (singola o cross), e la v1 fa **single elimination**. Le rotte entrano nel
  contratto solo a **M3-B conclusa**: fino ad allora qui non c'è nulla da tipizzare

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
