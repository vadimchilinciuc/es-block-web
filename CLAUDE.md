# CLAUDE.md

> Contesto di progetto. Claude lo legge a ogni sessione, e ogni subagent lo eredita.

## Progetto

- **Nome**: es-block-web (package `es-block-web`)
- **Cosa fa**: la **PWA** della piattaforma di tornei esports ES-BLOCK — auth, profilo,
  clan/squad, tornei, bracket, upload degli screenshot, classifiche.
- **Backend**: repo separato `../ES-BLOCK-FASTIFY`, Fastify + MongoDB, in ascolto su
  `http://localhost:3001`, OpenAPI su `/docs/json`. **È la fonte di verità dei tipi e
  del contratto.** Non si modifica da qui.
- **Stato**: scaffolding. Nessuna funzionalità di prodotto implementata.
  Stato reale → `docs/MILESTONE_TRACKER.md`.

## Stack

- React 19 + Vite 7, TypeScript 5.9 **strict** (+ `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`), ESM
- TanStack Router (**file-based**: `src/routes/` → `src/routeTree.gen.ts`, generato)
- TanStack Query (client unico in `src/lib/query-client.ts`)
- Tailwind CSS 4 (config CSS-first in `src/styles/index.css`, `@theme`) — **tema dark unico**
- PWA: `vite-plugin-pwa` (`generateSW`, `registerType: 'autoUpdate'`)
- Contratto API: `openapi-typescript` + `openapi-fetch` (`ADR-002`)
- Test: Vitest + Testing Library + jsdom
- Lint/format: ESLint 9 flat (type-checked) + Prettier, husky + lint-staged

## Comandi (solo script realmente presenti in `package.json`)

```bash
npm install
npm run dev           # Vite su :3000, proxy /api → :3001
npm run build         # router:generate + tsc -b + vite build   (poi: npm run preview)
npm run typecheck     # router:generate + tsc -b --noEmit
npm test              # vitest run                              (watch: npm run test:watch)
npm run lint          # eslint .                                (fix: npm run lint:fix)
npm run format
npm run api:generate  # scarica lo spec da :3001 e rigenera src/lib/api/schema.d.ts
```

- `npm run dev` funziona **senza backend**; `api:generate` invece lo richiede acceso.
- Il pre-commit esegue `lint-staged`: prima `prettier --write`, poi `eslint --fix`.

## Struttura

```
public/                     # favicon, icone PWA (icons/icon-*.png)
src/
  main.tsx                  # mount: QueryClientProvider + RouterProvider
  routeTree.gen.ts          # GENERATO da tsr, non si modifica a mano
  routes/                   # una rotta per file (file-based routing)
  components/               # componenti condivisi, senza logica di dominio
  features/                 # una cartella per dominio: auth/, profile/
  lib/api/                  # client generato + errori (vedi il suo README)
  lib/query-client.ts
  styles/index.css          # @theme Tailwind: token di colore e font
  test/setup.ts
docs/                       # PROJECT_CONTEXT, MILESTONE_TRACKER, adr/
```

Il flusso è: `routes/` (composizione della pagina) → `features/<dominio>/` (hook di
query/mutation + componenti del dominio) → `lib/api/` (chiamata tipizzata).
Un componente **non chiama `fetch` da solo** e non importa `api` direttamente: passa da
un hook della feature.

## Regole non negoziabili

1. **`src/lib/api/schema.d.ts` e `src/routeTree.gen.ts` sono generati.** Non si
   modificano a mano: si rigenerano. Se il typecheck si rompe dopo una rigenerazione,
   il contratto è cambiato — si adegua il codice, non il file generato.
2. **Nessun tipo di richiesta/risposta scritto a mano.** Il backend è la fonte di verità.
   Niente `as` per far tacere il compilatore su una risposta dell'API.
3. **Errori nel formato di `API_CONVENTIONS.md` del backend** (`statusCode`, `error`,
   `message`, `details`): si gestiscono con `ApiError` (`src/lib/api/errors.ts`), e
   `message` è già in italiano — non si riscrive lato client.
4. **Nessuna eccezione silenziata.** `catch` vuoto, o che restituisce un valore neutro,
   è vietato. Un errore che non arriva alla UI è un bug.
5. **Nessun segreto nel bundle.** Tutto ciò che ha prefisso `VITE_` è pubblico.
6. **Nessun valore hardcoded**: URL, soglie, timeout → `import.meta.env` o costanti
   dichiarate, mai letterali sparsi.
7. **Il wallet non è mai obbligatorio**: nessun flusso può richiederlo per funzionare.
8. **Ogni bugfix nasce con un test** che fallisce prima della fix.
9. **Niente dipendenze nuove senza chiedere.** Proponi e aspetta l'ok.
10. **Accessibilità**: ogni controllo interattivo è raggiungibile da tastiera e ha un
    nome accessibile. I test si scrivono con `getByRole`, non con `data-testid`.

**Convenzioni da definire** (non improvvisare, chiedi): dove vive l'access token e come si
rinnova, gestione degli stati di caricamento/errore condivisi, design system e libreria di
componenti, i18n, strategia offline oltre al precache dell'app shell, telemetria.

## Design

Mobile-first per i flussi **Player**, desktop-first per **Creator/Referee**. Nessuna
funzionalità è vietata su un dispositivo: cambia la priorità di progettazione, non
l'accesso. Dettaglio in `docs/PROJECT_CONTEXT.md`.

## Dove trovare le cose

- `docs/MILESTONE_TRACKER.md` — stato reale e prossimi passi
- `docs/PROJECT_CONTEXT.md` — visione, confini, decisioni
- `docs/adr/` — decisioni architetturali (`ADR-000-template.md` è il template)
- `docs/ENVIRONMENT_NOTES.md` — **ambiente Windows**: trappole note e verificate. Leggerlo
  prima di diagnosticare problemi di porte, build o dev server
- `src/lib/api/README.md` — come si rigenera e si usa il client
- `src/features/*/README.md` — cosa ci va e cosa è ancora da decidere
- **Backend** (sola lettura): `../ES-BLOCK-FASTIFY/docs/API_CONVENTIONS.md`,
  `docs/PROJECT_CONTEXT.md`, `docs/adr/`

## Debiti noti (accertati, da non «scoprire» di nuovo)

- I tipi generati **non** fermano un campo in eccesso nel corpo di una richiesta
  (TypeScript non applica il controllo sulle proprietà superflue attraverso un
  generico): campo mancante e tipo sbagliato sì, campo di troppo no.
- Le icone in `public/icons/` sono un segnaposto grafico generato, non un logo.
- Non esiste CI, né coverage, né test end-to-end.
- L'aggiornamento del service worker non viene comunicato all'utente: `autoUpdate`
  aggiorna in silenzio al reload.

## Routing degli agenti

| Dominio del task                    | Agente              | Ambito file                      |
| ----------------------------------- | ------------------- | -------------------------------- |
| React / TypeScript / routing / dati | `frontend-engineer` | `src/`, config                   |
| Test e edge case                    | `test-engineer`     | `src/**/*.test.tsx`, `src/test/` |
| UI, accessibilità, responsive       | `ui-reviewer`       | tutto (sola lettura)             |

Se un task non rientra in nessuna riga, **non inventare un agente**: gestiscilo nella
sessione principale.

**Mai riprendere un agente il cui contesto precede modifiche altrui sugli stessi file:
in quel caso, agente nuovo.** Il contesto di un agente contiene la _sua_ versione dei
file: se riscrive invece di fare edit mirati, cancella in silenzio il lavoro fatto nel
frattempo. Prima di riprenderlo, chiediti se qualcuno ha toccato quei file dopo di lui;
se sì, o se non lo sai, aprine uno nuovo.

## Come voglio lavorare

- Per task non banali: **prima il piano, poi il codice**. Aspetta la mia approvazione.
- Delega in **sequenza**, non in parallelo, se non te lo chiedo esplicitamente.
- Quando deleghi, chiedi all'agente un **riassunto**, non tutto il codice prodotto.
- Se una scelta architetturale ha più di una strada sensata, **fermati e chiedi**;
  se la decisione è strutturale, aprine un ADR in `docs/adr/`.
- Aggiorna `docs/MILESTONE_TRACKER.md` dopo ogni blocco completato.
- **Report di fine task**: al termine di **ogni** task scrivi il report in
  `docs/LAST_REPORT.md`, sovrascrivendo il precedente (cosa fatto, file toccati, comandi
  eseguiti con esito, comandi **non** eseguiti e perché, problemi aperti). Va scritto anche
  se il task fallisce o viene interrotto, e anche per i task **read-only**: il vincolo di
  sola lettura riguarda codice e documenti del progetto, non il report di processo (in quel
  caso «file toccati: nessuno» è a sua volta un'informazione). Il file è in `.gitignore`.
- Rispondimi in italiano.
