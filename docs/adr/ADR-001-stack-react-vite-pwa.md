# ADR-001 — Stack del frontend: React + Vite, PWA-first

- **Stato:** accettata
- **Data:** 2026-08-10
- **Decisori:** owner del progetto
- **Milestone di attuazione:** scaffolding; verificata da FE-M1 in
  `docs/MILESTONE_TRACKER.md`
- **Supera:** nessuno

---

## Contesto

Il backend (`../ES-BLOCK-FASTIFY`) esiste, è in evoluzione attiva ed espone un'API REST
documentata in OpenAPI. Il suo `PROJECT_CONTEXT.md` dichiara come target «Web + PWA
mobile», con le console coperte **via companion mobile** (lo screenshot si condivide
dalla console al telefono e si carica sulla piattaforma), e le app native «rimandate
senza data». Lo stack del frontend era però esplicitamente segnato `[INPUT RICHIESTO]`:
nessuna scelta era stata presa, e questo repo nasce vuoto.

I vincoli che stringono:

1. **Il go-to-market passa da link condivisibili.** L'acquisizione è affidata a
   influencer gaming con doppio ruolo giudice/promoter: la pagina di un torneo deve
   aprirsi con un tap da una descrizione YouTube, da una story o da una chat Discord,
   **senza installare niente**.
2. **I flussi Creator e Referee si usano da PC.** Creare un torneo è un form lungo;
   arbitrare una disputa significa confrontare due screenshot affiancati e leggere uno
   storico. Il web non è un canale secondario: è dove questi ruoli lavorano.
3. **Il flusso critico Player nasce sul telefono.** Lo screenshot di fine partita sta
   nella galleria del telefono, o ci arriva dalla console.
4. **Rischio normativo e di piattaforma sui contenuti crypto/NFT.** Il progetto prevede
   token, NFT trofeo e withdraw a partire da M6 del backend.

Non decidere significa non poter scrivere una riga di frontend.

---

## Decisione

### D1 — React 19 + Vite come stack applicativo

Single-page application in React 19, TypeScript strict, build con Vite. Routing e stato
server con TanStack Router e TanStack Query, stile con Tailwind CSS.

### D2 — La PWA è il prodotto, non un ripiego

Il web installabile è il **canale di distribuzione primario**: manifest, service worker,
icone e installabilità sono requisiti di FE-M1, non un'aggiunta successiva. Il prodotto
deve funzionare interamente in un browser, senza installazione.

### D3 — Capacitor è l'uscita verso gli store, quando servirà

Se e quando servirà una presenza negli app store o una capacità nativa che il web non
offre, la strada è **Capacitor**: incapsula la stessa build web in un contenitore
nativo, senza riscrivere l'interfaccia. È una decisione **futura e condizionata**: oggi
non si installa nulla, non si aggiungono dipendenze e non si piega il codice per
prepararlo.

Le condizioni che riaprono la questione, dichiarate ora così che si riconoscano quando
si presentano:

- servono **push notification affidabili su iOS** (le web push su iOS richiedono che
  l'utente abbia aggiunto la PWA alla schermata Home, ed è un requisito che molti utenti
  non soddisfano);
- la **presenza negli store** diventa un requisito di distribuzione o di credibilità;
- serve una capacità nativa non coperta dal web per un flusso critico.

### D4 — Tema dark unico

Un solo tema, scuro. Un tema chiaro è una decisione di prodotto con un costo di
manutenzione su ogni componente: si prende quando serve, non si lascia acceso «nel caso».

### Cosa questa decisione NON autorizza

- **Non autorizza a installare Capacitor ora**, né ad aggiungere astrazioni «in vista
  del nativo». Nessun wrapper su `fetch`, storage o notifiche per «renderlo portabile».
- **Non autorizza il rendering lato server.** Vite in modalità SPA basta a un'app dietro
  login. Se le pagine pubbliche di torneo diventeranno un canale SEO, servirà un ADR.
- **Non decide il design system**: resta aperto (`PROJECT_CONTEXT.md` §4).
- **Non decide dove vive il token di autenticazione**: è una decisione di sicurezza a
  sé, da prendere in FE-M1 con il suo ADR.
- **Non promette il funzionamento offline.** Il service worker mette in cache l'app
  shell; i dati sono online. Una vera modalità offline è un'altra decisione.

---

## Alternative considerate

### Alternativa A — React Native (con React Native Web per il browser)

- **In sintesi:** un solo codice React Native per iOS, Android e — tramite
  `react-native-web` — anche per il browser.
- **A favore:** app native fin dal primo giorno, accesso pieno alle API di sistema
  (fotocamera, push affidabili, condivisione), esperienza di scorrimento e gesture
  native sui flussi mobile, che qui sono la maggioranza.
- **Contro:**
  - **il web non è irrinunciabile, è essenziale, e in RN è il bersaglio più debole.**
    Il GTM si regge su link condivisibili che si aprono al primo tap: in RN il web è un
    layer di compatibilità, non il target primario;
  - **i flussi Creator e Referee sono da desktop**, con form lunghi, tabelle dense e
    viste affiancate. `react-native-web` rende questo tipo di interfaccia con attrito
    costante: layout, accessibilità e input da tastiera vanno ricostruiti;
  - **in pratica diventano due prodotti da mantenere.** La promessa «un codice per
    tutto» si rompe sul primo componente che deve comportarsi diversamente su web e su
    mobile, e da lì in poi ogni schermata ha due percorsi da testare;
  - store obbligatori per distribuire: fee del 30% sugli acquisti digitali e policy
    restrittive su crypto e NFT, applicate proprio all'economia a token del progetto;
  - tempi di rilascio dettati dalla revisione degli store, su un prodotto che nella
    fase iniziale cambia ogni settimana.
- **Perché scartata:** il web è irrinunciabile e in RN sarebbe il target peggio servito,
  mentre il vantaggio nativo che RN porta oggi non serve a nessun flusso di FE-M1.
  Paghiamo un costo certo e permanente per un beneficio ipotetico e rimandabile.

### Alternativa B — Next.js

- **In sintesi:** React con rendering lato server, routing a file, ecosistema ampio.
- **A favore:** SEO sulle pagine pubbliche di torneo, primo caricamento più rapido su
  rete lenta, un solo progetto se un giorno servisse del backend-for-frontend.
- **Contro:** introduce un **secondo runtime da far girare e da mettere in
  produzione**, mentre un backend Fastify esiste già ed è la fonte di verità. Il
  prodotto è per la quasi totalità dietro login, dove SSR non porta nulla. La PWA
  installabile con Next è possibile ma meno diretta di `vite-plugin-pwa`.
- **Perché scartata:** aggiunge un processo server e una superficie di deploy per un
  beneficio (SEO) che riguarda una minoranza di pagine oggi inesistenti. Se quelle
  pagine diventeranno un canale di acquisizione, si riapre con un ADR.

### Alternativa C — Vue / Svelte + Vite

- **In sintesi:** stesso modello (SPA + Vite + PWA), framework diverso.
- **A favore:** Svelte produce bundle più piccoli; Vue ha una curva d'ingresso dolce.
- **Contro:** nessun vantaggio decisivo per questo progetto, ed ecosistema più stretto
  proprio dove servirà (componenti per bracket, tabelle, gestione di form complessi).
- **Perché scartata:** la scelta del framework non è il collo di bottiglia; React ha il
  bacino di librerie e di persone più ampio, e l'uscita verso Capacitor resta identica.

### Non fare nulla

- **Cosa comporta:** nessun frontend. Il backend continua a essere verificabile solo
  via Swagger e nessun utente reale può usare la piattaforma.
- **Perché scartata:** il backend ha chiuso M1 e le sue API di auth sono in piedi. Il
  rischio ora è opposto: un'API che si consolida senza un client reale che la eserciti
  scopre tardi i propri difetti di contratto.

---

## Conseguenze

### Positive

- Un link apre il prodotto: nessuna installazione tra la campagna e l'utente.
- **Nessun gatekeeper**: si rilascia quando si vuole, nessuna fee del 30%, nessuna
  policy di store che possa entrare nel merito di token e NFT.
- I flussi desktop di Creator e Referee sono di casa, non un adattamento.
- Un solo linguaggio e un solo modello di componenti tra tutti i dispositivi.
- Build veloce e HMR immediato: il ciclo di lavoro resta corto.

### Negative e costi accettati

- **Le push notification su iOS sono deboli**: funzionano solo se l'utente ha aggiunto
  la PWA alla schermata Home. Su un prodotto a tornei, dove l'avviso «la tua partita
  inizia» conta, è una limitazione reale. È **il** motivo che porterà a Capacitor.
- **Nessuna presenza negli store**: si perde il canale di scoperta organica, e va
  compensato dal GTM via influencer già previsto.
- L'installazione della PWA è meno evidente dell'installazione da store: serve un invito
  esplicito nella UI, e va progettato.
- SPA senza SSR: il primo caricamento è più pesante di una pagina renderizzata sul
  server, e va tenuto sotto controllo con il code splitting per rotta.

### Impatto sul codice

Tocca tutto il repo: è la decisione fondativa. `package.json`, `vite.config.ts`,
struttura di `src/`. Nessun impatto sul backend, che non cambia.

### Debito accettato consapevolmente

- **Nessun canale nativo per le notifiche.** Rientro: quando un avviso tempestivo
  diventerà parte del prodotto e le web push su iOS non basteranno.
- **Nessuna strategia offline oltre al precache dell'app shell.** Rientro: quando un
  flusso dovrà essere completabile senza rete (candidato naturale: la coda di upload
  degli screenshot).
- **Tema unico:** un eventuale tema chiaro andrà ripassato su ogni componente.

---

## Verifica

- [x] `npm run dev` serve una pagina, `npm run build` produce `dist/` con
      `manifest.webmanifest` e `sw.js`
- [x] Il manifest ha `name`, `start_url`, `display: standalone` e icone 192/512 + maskable
- [ ] Chrome propone l'installazione dell'app da `npm run preview` (FE-M1)
- [ ] L'app installata si apre in finestra propria e mostra le pagine di auth (FE-M1)
- [ ] Nessuna dipendenza Capacitor in `package.json` finché non c'è un ADR che la
      introduce

---

## Riferimenti

- `../ES-BLOCK-FASTIFY/docs/PROJECT_CONTEXT.md` — §1 target di piattaforma e GTM, §6 rischi
- `docs/adr/ADR-002-contratto-api-generato.md` — come il client consuma l'API
- `docs/PROJECT_CONTEXT.md` §2 — mobile-first Player / desktop-first Creator e Referee
