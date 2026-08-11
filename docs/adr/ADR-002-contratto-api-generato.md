# ADR-002 — Il contratto API si genera dallo spec OpenAPI

- **Stato:** accettata
- **Data:** 2026-08-10
- **Decisori:** owner del progetto
- **Milestone di attuazione:** scaffolding (script e client); esercitata da FE-M1
- **Supera:** nessuno
- **Emendamenti:** 2026-08-10 — una premessa è decaduta, la decisione resta. L'ADR
  argomentava (§ Alternative A, § Conseguenze) che lo spec fosse impreciso perché
  derivato da JSON schema scritti per validare. Il backend ha poi introdotto un
  contratto whitelist con `$id` stabili: i tipi generati sono ora nominati e precisi.
  Il motivo principale della scelta — leggibilità del diff e controllo su cache e
  invalidazioni — non dipendeva da quella premessa e non cambia.

---

## Contesto

Il backend espone uno spec OpenAPI su `http://localhost:3001/docs/json`, prodotto da
`@fastify/swagger` a partire dai JSON schema che validano le rotte. Lo spec **non è
documentazione scritta a parte**: è derivato dagli stessi schemi che il server usa per
accettare o rifiutare una richiesta. Quando una rotta cambia, lo spec cambia con lei.

Il backend è in evoluzione attiva: ha appena chiuso M1 e ha davanti cinque milestone che
introdurranno clan e squad, tornei, economia a token e verifica degli screenshot. Le
rotte esistenti cambieranno.

Il frontend deve decidere **come conosce** il contratto. Le opzioni reali sono tre:
scriverlo a mano, generarlo, o non tipizzarlo affatto. Senza una decisione, il default
di fatto è la prima — si scrive un'interfaccia `UserProfile` a mano perché serve subito
— ed è la peggiore: quando il backend rinomina un campo, il client continua a compilare
e si rompe a runtime, davanti a un utente.

Vincoli aggiuntivi:

- il backend definisce in `docs/API_CONVENTIONS.md` un **formato unico degli errori**
  (`statusCode`, `error`, `message`, `details`) e una forma unica di paginazione: il
  client deve rispettarli, non reinventarli;
- lo spec non è sempre raggiungibile (backend spento, sviluppo offline): la generazione
  non può essere un passaggio obbligato di ogni build.

---

## Decisione

### D1 — I tipi dell'API si generano, e l'output si committa

`npm run api:generate` scarica lo spec e rigenera `src/lib/api/schema.d.ts`, che **viene
committato**. Il file è generato: non si modifica a mano, si rigenera.

Committare l'output ha tre effetti voluti: la build non dipende da un backend acceso;
`git diff` su quel file **mostra esattamente cosa il backend ha cambiato**, ed è la
review del contratto; chiunque cloni il repo compila subito.

### D2 — Lo strumento è `openapi-typescript`, il client è `openapi-fetch`

`openapi-typescript` produce **solo tipi** (`.d.ts`, zero runtime).
`openapi-fetch` è un wrapper su `fetch` di circa 6 kB che usa quei tipi per verificare a
compile-time percorso, metodo, corpo e forma della risposta.

### D3 — La generazione non è nel percorso di `build`

`api:generate` è uno script separato, invocato a mano quando il backend cambia. `build`,
`typecheck` e `test` non lo eseguono: una build non deve fallire perché una porta è
chiusa.

### D4 — Il typecheck è il rilevatore delle rotture

Dopo una rigenerazione, `npm run typecheck` elenca ogni chiamata che il backend ha
rotto. È il meccanismo che vogliamo: **un errore di compilazione qui è il valore, non il
fastidio**. Non si zittisce con un `as`.

### D5 — Gli errori si normalizzano in un punto solo

`unwrap()` (`src/lib/api/client.ts`) trasforma ogni status ≥ 400 in un `ApiError`
(`src/lib/api/errors.ts`) costruito secondo `API_CONVENTIONS.md`, con un fallback per le
risposte malformate (proxy, gateway, backend giù). Nessun componente ispeziona una
`Response` a mano.

### Cosa questa decisione NON autorizza

- **Non autorizza a scrivere tipi di richiesta o risposta a mano** «solo per questa
  volta», né a fare `as SomeType` su un risultato dell'API.
- **Non autorizza a modificare `schema.d.ts`**, nemmeno per una correzione ovvia: se lo
  spec è sbagliato, il difetto è nel backend e va segnalato lì.
- **Non introduce validazione a runtime** delle risposte. I tipi generati sono una
  promessa verificata a compile-time; nessuno controlla a runtime che il server la
  mantenga. Se servirà (ipotesi: risposte non fidate, o bug ricorrenti di contratto),
  serve un ADR e uno schema runtime tipo Zod.
- **Non decide come si organizzano gli hook di query**: chiavi di cache, invalidazioni
  e naming stanno in `features/`, e non sono materia di questo ADR.

---

## Alternative considerate

### Alternativa A — Orval

- **In sintesi:** genera dallo spec **tipi, client e hook di TanStack Query** già
  pronti, con mock opzionali per i test.
- **A favore:** meno codice a mano; gli hook nascono già allineati alle rotte; supporta
  la generazione di mock MSW, utili nei test.
- **Contro:**
  - **genera codice, non solo tipi**: l'output è un volume di sorgenti generati che
    finisce nel repo e nel bundle, e ogni rigenerazione produce diff ampi in cui la
    modifica sostanziale del backend è difficile da vedere. Proprio la leggibilità del
    diff è uno dei motivi per cui committiamo l'output (D1);
  - **decide per noi le chiavi di cache e la forma degli hook.** Con un backend in
    evoluzione, le chiavi di cache e le invalidazioni sono decisioni di prodotto: qual è
    la granularità di un torneo, cosa si invalida dopo un upload. Un generatore le
    sceglie in modo meccanico, e riprendersele dopo costa più che scriverle;
  - **la qualità dell'output dipende dalla qualità dello spec.** Lo spec qui è derivato
    dai JSON schema di Fastify, che sono scritti per validare, non per descrivere: molte
    risposte sono tipizzate in modo lasco. Un generatore di client su uno spec impreciso
    produce astrazioni precise su dati imprecisi;
  - un livello in più da capire quando qualcosa non torna: prima l'hook generato, poi il
    client generato, poi `fetch`.
- **Perché scartata:** il beneficio è risparmiare un wrapper di poche righe per rotta; il
  costo è cedere il controllo su cache e invalidazioni, e rendere illeggibili i diff che
  sono il nostro strumento principale per accorgerci che il backend è cambiato. Se un
  giorno le rotte saranno molte, stabili e con uno spec accurato, l'equilibrio può
  cambiare: rientro con un nuovo ADR.

### Alternativa B — Tipi scritti a mano

- **In sintesi:** si dichiarano le interfacce nel frontend, leggendo lo spec o il codice
  del backend.
- **A favore:** nessuno strumento, nessun passaggio di generazione, tipi esattamente
  della forma che serve.
- **Contro:** **si desincronizzano in silenzio**. Un campo rinominato nel backend lascia
  il frontend compilabile e rotto a runtime. Il costo cresce a ogni milestone.
- **Perché scartata:** è esattamente il difetto che questa decisione esiste per
  impedire.

### Alternativa C — Nessuna tipizzazione (`fetch` + `any`)

- **In sintesi:** si chiama `fetch` e si usa la risposta come viene.
- **A favore:** zero attrito immediato.
- **Contro:** annulla il motivo per cui il progetto è in TypeScript strict; ogni errore
  di contratto si scopre in produzione.
- **Perché scartata:** incompatibile con `CLAUDE.md`.

### Non fare nulla

- **Cosa comporta:** ogni sviluppatore decide per conto suo, e nel repo convivono le
  tre alternative sopra.
- **Perché scartata:** l'incoerenza costa più di qualunque scelta fatta ora.

---

## Conseguenze

### Positive

- Il backend rompe il contratto → **il frontend non compila**, e succede in locale, non
  in produzione.
- `git diff src/lib/api/schema.d.ts` è il registro leggibile di cosa l'API ha cambiato.
- Nessun codice generato nel bundle: `openapi-typescript` produce solo tipi, e
  `openapi-fetch` pesa circa 6 kB.
- Chiavi di cache e invalidazioni restano decisioni nostre, prese dove si vedono.

### Negative e costi accettati

- **Serve disciplina**: se nessuno esegue `api:generate`, i tipi invecchiano e tornano a
  essere tipi scritti a mano, con la falsa sicurezza in più. Va fatto a ogni cambio del
  backend, ed è un passaggio manuale.
- Ogni rotta richiede il suo hook a mano in `features/` (poche righe, ma vanno scritte).
- La qualità dei tipi è quella dello spec: dove i JSON schema del backend sono laschi,
  i tipi generati sono laschi. Il rimedio sta nel backend, non qui.
- Nessuna verifica a runtime: se il server risponde diversamente da come dichiara, il
  client se ne accorge sbagliando.

### Impatto sul codice

`src/lib/api/` (`schema.d.ts` generato, `client.ts`, `errors.ts`), lo script
`api:generate` in `package.json`, e la voce di `.prettierignore` che esclude il file
generato dalla formattazione. Nessun impatto sul backend.

### Debito accettato consapevolmente

- **I campi in eccesso nel corpo di una richiesta non vengono intercettati.** Un campo
  mancante o di tipo sbagliato fa fallire il typecheck; un campo _di troppo_ no, perché
  TypeScript non applica il controllo sulle proprietà superflue quando l'oggetto
  attraversa un parametro generico. Un form che invia un campo tolto dal contratto
  compila e viene scartato dal server. Rientro: se il difetto si presenta davvero, si
  valuta una validazione a runtime del corpo — che oggi sarebbe un'astrazione senza
  caso d'uso.
- Nessuna verifica automatica che i tipi siano aggiornati (un controllo in CI che
  rigenera e confronta). Rientro: quando esisterà una CI.

### Limite noto: i vincoli di validazione non attraversano il generatore

`openapi-typescript` traduce i **tipi**, non i **vincoli**: `minLength`, `format` e
`pattern` restano nello spec ma non hanno un corrispondente in TypeScript, e in
`schema.d.ts` un `username` con `minLength: 3` è uno `string` come tutti gli altri.

La conseguenza pratica è in `src/features/auth/validation.ts`: `USERNAME_MIN_LENGTH` e
`PASSWORD_MIN_LENGTH` sono una **copia dichiarata** dei valori del backend
(`src/schemas/auth/auth.schema.ts`), con la provenienza scritta nel file, non una
regola decisa dal frontend. È l'unica eccezione al principio «nessun contratto scritto a
mano», ed è ristretta a due numeri.

Il rischio è il **drift silenzioso**: se il backend alza la lunghezza minima, qui non si
rompe niente — il typecheck resta verde e il difetto emerge solo a runtime, come un `400`
che la UI mostra sul campo. Non è una perdita di dati né una falla di sicurezza (la
validazione che conta è quella del server), è un messaggio d'errore evitabile mostrato
all'utente.

**Mitigazione possibile, non fatta ora:** estrarre i vincoli dallo spec dentro
`api:generate` e generarli come costanti (nello spec `minLength` c'è davvero). Due
costanti non giustificano uno script di generazione in più da mantenere. **Rientro:**
quando i form cresceranno — più campi con vincoli, o vincoli che cambiano nel backend
più di una volta.

---

## Verifica

- [x] `npm run api:generate` è presente in `package.json` e punta a `:3001/docs/json`
- [x] `src/lib/api/schema.d.ts` è committato ed escluso da Prettier ed ESLint
- [x] `unwrap()` lancia un `ApiError` su status ≥ 400, con test che coprono corpo
      conforme, `details` di validazione e corpo malformato
- [x] `npm run api:generate` eseguito contro il backend reale (spec OpenAPI 3.1),
      output in albero e pronto al commit
- [ ] Nessuna interfaccia di richiesta/risposta scritta a mano fuori da `schema.d.ts`
      (controllo a ogni review)

---

## Riferimenti

- `../ES-BLOCK-FASTIFY/docs/API_CONVENTIONS.md` — formato errori, paginazione, naming
- `src/lib/api/README.md` — procedura operativa di rigenerazione
- `docs/adr/ADR-001-stack-react-vite-pwa.md` — lo stack che consuma questo contratto
