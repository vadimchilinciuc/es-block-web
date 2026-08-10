# es-block-web — Project Context

**Scopo del documento:** tenere il frontend allineato a un'architettura decisa, e
impedire che cresca per accumulo di schermate.
**Fonte di verità:** questo file per i confini e le decisioni del **frontend**,
`docs/MILESTONE_TRACKER.md` per lo stato, `docs/adr/` per le decisioni strutturali.
Per **visione di prodotto e dominio** la fonte resta il backend:
`../ES-BLOCK-FASTIFY/docs/PROJECT_CONTEXT.md`.
**Stato:** scaffolding completato, FE-M1 non ancora aperta.

> Le sezioni marcate **[INPUT RICHIESTO]** contengono segnaposto: nessuna decisione è
> stata presa e nulla va dedotto dal codice, che su quei punti è muto.

---

## 1. Visione (derivata dal backend)

> Una piattaforma per tornei esport online con **economia interna a token**: i giocatori
> pagano il biglietto d'ingresso in token, il montepremi è auto-finanziato dai biglietti,
> la piattaforma trattiene una fee. Web3-**ready**, mai web3-**only**.

Quel che il frontend deve rendere possibile, pilastro per pilastro:

| Pilastro (backend)         | Cosa significa per la PWA                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Economia chiusa**        | saldo e movimenti leggibili come un estratto conto, mai un numero solo. Il costo del biglietto è visibile **prima** dell'iscrizione                   |
| **Progressione a leghe**   | la posizione in lega è informazione di ritorno quotidiano: sta nella schermata iniziale, non in un menu                                               |
| **Verifica dei risultati** | l'upload dello screenshot è il flusso mobile critico: si fa col telefono, spesso in fretta, spesso con rete scadente                                  |
| **Clan → Squad**           | due livelli distinti anche nella UI: il clan è l'identità, la squad è chi scende in campo. Il lock 14 giorni si spiega **prima** del cambio, non dopo |

### Web3-ready, non web3-only

Il wallet è **opzionale e lo resta per sempre**. Nella UI questo ha una conseguenza
operativa: nessuna schermata di onboarding può iniziare con «collega il wallet», nessuna
funzionalità di gioco può essere dietro a un wallet, e le sezioni web3 (claim NFT,
withdraw) sono **additive**, mai un passaggio obbligato. SIWE, quando arriverà, sarà un
secondo bottone di login, mai l'unico.

### Ruoli

`Player`, `Creator`, `Referee`, `Admin`. Sul profilo sono un **array**: un utente può
averne più di uno, e la UI non deve assumere il contrario.

---

## 2. Principio di design: due priorità, un solo prodotto

**Mobile-first per i flussi Player. Desktop-first per i flussi Creator e Referee.**

| Flusso                            | Ruolo   | Priorità di design | Perché                                                                         |
| --------------------------------- | ------- | ------------------ | ------------------------------------------------------------------------------ |
| Iscrizione a un torneo            | Player  | **mobile-first**   | si decide di giocare mentre si è altrove                                       |
| Bracket e calendario              | Player  | **mobile-first**   | si consulta di continuo, in mezzo alle partite                                 |
| Upload dello screenshot           | Player  | **mobile-first**   | lo screenshot **nasce** sul telefono: da mobile, o via companion dalla console |
| Classifiche e leghe               | Player  | **mobile-first**   | consultazione breve e ripetuta                                                 |
| Creazione e configurazione torneo | Creator | **desktop-first**  | form lungo, molti campi interdipendenti, si compila una volta con calma        |
| Gestione del torneo in corso      | Creator | **desktop-first**  | serve la visione d'insieme di molte partite insieme                            |
| Dispute e arbitraggio             | Referee | **desktop-first**  | confronto di due screenshot affiancati e lettura di uno storico                |

**Nessuna funzionalità è vietata su un dispositivo.** Un Creator crea un torneo dal
telefono e un Player carica lo screenshot dal PC: cambia quanto è comodo, non se è
possibile. «Desktop-first» significa che il layout largo è quello progettato per primo e
quello su cui si misura la qualità; la versione stretta resta **funzionante e
completa**, non un rimando a «apri da computer».

Conseguenze pratiche, valide da subito:

1. I breakpoint si scrivono nella direzione della priorità: `class="…"` per lo stato
   base e `sm:`/`lg:` per l'altro. Non si mescolano le due direzioni nella stessa vista.
2. Un flusso critico non si progetta dietro a un `hover`: sul touch non esiste.
3. Le tabelle dense dei flussi Creator/Referee devono avere una resa a schede su
   viewport stretto, non uno scroll orizzontale come unica risposta.
4. La safe area (notch, barra gesture) è un vincolo di layout, non una correzione finale.

---

## 3. Stack (verificato, non assunto)

| Livello          | Scelta                                       | Note                                                       |
| ---------------- | -------------------------------------------- | ---------------------------------------------------------- |
| Runtime di build | Node `>=20.19`                               | richiesto da Vite 7                                        |
| Linguaggio       | TypeScript 5.9 strict                        | + `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` |
| UI               | React 19                                     |                                                            |
| Build            | Vite 7                                       | proxy `/api` → `:3001` in sviluppo                         |
| Routing          | TanStack Router, file-based                  | `src/routeTree.gen.ts` è generato                          |
| Dati server      | TanStack Query                               | client unico, retry che non insiste sui 4xx                |
| Stile            | Tailwind CSS 4, CSS-first                    | token in `@theme`, **tema dark unico**                     |
| PWA              | `vite-plugin-pwa` (Workbox)                  | `generateSW`, `autoUpdate`                                 |
| Contratto API    | `openapi-typescript` + `openapi-fetch`       | `ADR-002`                                                  |
| Test             | Vitest + Testing Library + jsdom             |                                                            |
| Qualità          | ESLint 9 flat type-checked + Prettier, husky | `eslint-config-prettier` per ultimo                        |

Scelte registrate in `docs/adr/ADR-001-stack-react-vite-pwa.md` (React + Vite PWA-first,
Capacitor come uscita futura verso gli store) e
`docs/adr/ADR-002-contratto-api-generato.md` (tipi generati dallo spec OpenAPI).

---

## 4. Architettura

```text
azione dell'utente
→ routes/<pagina>.tsx           composizione della pagina, niente logica di dominio
→ features/<dominio>/           hook di query/mutation + componenti del dominio
→ lib/api/client.ts             api.GET/POST tipizzati + unwrap()
→ lib/api/schema.d.ts           GENERATO dallo spec del backend
→ HTTP → ES-BLOCK-FASTIFY
```

Convenzioni che valgono da subito:

1. **Un componente non chiama `fetch`** e non importa `api` direttamente: passa da un
   hook della feature. Così la chiave di cache di una risorsa vive in un posto solo.
2. **Gli errori arrivano come `ApiError`** (`src/lib/api/errors.ts`), con `statusCode` e
   `details` per campo. Il `message` del backend è già in italiano e si mostra così.
3. **`components/` non conosce il dominio.** Se un componente ha bisogno di sapere cos'è
   un torneo, sta in `features/`, non in `components/`.
4. **Niente stato globale** oltre alla cache di TanStack Query finché non c'è un caso
   d'uso che lo richieda: lo stato server è già gestito, e duplicarlo è la fonte più
   comune di schermate che mostrano dati vecchi.

Da decidere, **non improvvisare**:

- ~~dove vivono i token e quando si rinnovano~~ → **deciso**, `ADR-003`: refresh in
  `localStorage`, access solo in memoria, token opachi, rinnovo al `401` in
  single-flight;
- **[INPUT RICHIESTO]** design system e libreria di componenti (a mano con Tailwind,
  o headless tipo Radix/Base UI);
- **[INPUT RICHIESTO]** i18n: oggi le stringhe sono in italiano nel codice;
- **[INPUT RICHIESTO]** strategia offline oltre al precache dell'app shell;
- **[INPUT RICHIESTO]** telemetria ed error reporting.

---

## 5. Confini

1. **Il backend è la fonte di verità.** Nessuna regola di dominio si riscrive qui: la
   validazione lato client serve a dare un feedback rapido, **non** a sostituire quella
   del server. Se le due divergono, quella giusta è del server.
2. **Nessun tipo di API scritto a mano.** Si rigenera.
3. **Nessun nuovo store di stato** senza un caso d'uso presente.
4. **Nessuna astrazione anticipata**: niente wrapper «per il futuro», niente componenti
   configurabili prima di avere due usi reali.
5. **Nessun segreto nel bundle.** Tutto ciò che ha prefisso `VITE_` è pubblico.
6. **Il wallet non è mai obbligatorio.**
7. **L'AI non chiude mai una disputa**: la UI non deve mai presentare l'esito estratto
   da un modello come definitivo. È una proposta, e la decisione è di un Referee umano.
8. **Ogni componente nuovo chiude una voce di checklist** del tracker.

### Gate anti-over-engineering

Prima di creare un componente, un hook, una feature o una dipendenza:

1. Quale voce esplicita della milestone attiva chiude?
2. La capacità è già fornita da una dipendenza approvata (Router, Query, Tailwind)?
3. Un componente o un hook esistente può essere esteso in modo coerente?
4. Completa un percorso end-to-end o aggiunge solo un altro strato?
5. Qual è l'implementazione più piccola e testabile che soddisfa lo scope attuale?

Se una risposta manca, il componente non si crea.

---

## 6. Piani

|       | Milestone               | In una riga                                                     |
| ----- | ----------------------- | --------------------------------------------------------------- |
| FE-M1 | PWA installabile e auth | l'app si installa e l'auth funziona contro l'API vera           |
| FE-M2 | Clan e Squad            | struttura sociale a due livelli, con il lock 14 giorni spiegato |
| FE-M3 | Tornei e bracket        | iscrizione, calendario, bracket, risultati                      |

FE-M2 e FE-M3 sono **bozze**: dipendono da M2 e M3 del backend, che oggi non sono
chiuse. Dettaglio in `docs/MILESTONE_TRACKER.md`.

### Fuori scope, con la condizione di rientro

- **App native negli store**: la strada è Capacitor sullo stesso codice (`ADR-001`), e
  si valuta quando servirà una capacità che il web non dà (push affidabili su iOS) o
  quando la presenza negli store diventerà un requisito di distribuzione.
- **Funzionalità web3** (claim NFT, withdraw, SIWE): arrivano con M6 del backend. Prima
  non esistono rotte con cui parlarci.
- **Rendering lato server**: non serve a un'app dietro login. Si riconsidera se le
  pagine pubbliche di torneo diventeranno un canale di acquisizione con requisiti SEO.

---

## 7. Rischi specifici del frontend

| Rischio                                           | Perché è serio                                                                                       | Mitigazione                                                                                                            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Il contratto API cambia sotto i piedi**         | il backend è in evoluzione attiva; un client con tipi scritti a mano scopre la rottura in produzione | tipi **generati** e committati: dopo `api:generate`, il typecheck elenca le rotture (`ADR-002`)                        |
| **Service worker che serve una versione vecchia** | l'utente vede dati o codice stantii e nessuno se ne accorge                                          | `autoUpdate` + nessun caching delle risposte API. Se servirà un avviso di aggiornamento, si aggiunge esplicitamente    |
| **Token nel posto sbagliato**                     | un access token in `localStorage` è leggibile da qualunque XSS                                       | la decisione è rimandata a un ADR di FE-M1, non presa per inerzia dal primo esempio trovato                            |
| **Upload screenshot su rete mobile scadente**     | è il flusso critico del prodotto, e fallisce proprio quando serve                                    | progresso visibile, errore comprensibile e **ritentabile**; nessun retry automatico che possa duplicare una submission |
| **Store: fee 30% e policy su crypto/NFT**         | se la distribuzione dipendesse dagli store, le policy detterebbero il modello economico              | la PWA non ha gatekeeper: è la distribuzione primaria, e resta tale (`ADR-001`)                                        |

---

## 8. Protocollo di lavoro

- Una milestone attiva alla volta.
- Ogni passo dichiara: milestone, voce di checklist, obiettivo, file toccati, criterio
  di accettazione.
- Il tracker si aggiorna **dopo ogni blocco completato**, non a fine milestone.
- Una decisione strutturale (stack, contratto API, dove vive il token, design system) si
  scrive come ADR in `docs/adr/`, partendo da `docs/adr/ADR-000-template.md`.
- Un ADR accettato vincola: cambiarlo richiede un nuovo ADR che lo superi.
- **Il repo del backend non si modifica da qui.** Se serve un cambiamento lato API, si
  segnala; non lo si aggira con una trasformazione lato client.

### Decisioni registrate

| ADR                                 | Decisione                                                                    | Attuazione          |
| ----------------------------------- | ---------------------------------------------------------------------------- | ------------------- |
| `ADR-001-stack-react-vite-pwa.md`   | React + Vite, PWA-first; Capacitor come uscita futura; React Native respinto | scaffolding         |
| `ADR-002-contratto-api-generato.md` | Tipi e client generati dallo spec OpenAPI del backend                        | scaffolding / FE-M1 |
