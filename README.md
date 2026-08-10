# es-block-web

PWA frontend della piattaforma di tornei esports **ES-BLOCK**.
Il backend vive in un repo separato: `../ES-BLOCK-FASTIFY` (Fastify + MongoDB), ed è la
**fonte di verità** del contratto API.

> Stato: **scaffolding**. Nessuna funzionalità di prodotto è implementata.
> Cosa esiste e cosa manca: `docs/MILESTONE_TRACKER.md`.

## Requisiti

- Node `>=20.19` (richiesto da Vite 7)
- npm
- Per lavorare contro l'API: il backend in ascolto su `http://localhost:3001`

## Avvio

```bash
npm install
cp .env.example .env.local   # opzionale: i default vanno bene in sviluppo
npm run dev                  # http://localhost:3000
```

`npm run dev` funziona anche **senza backend**: le pagine si aprono, le chiamate
falliscono. In sviluppo le richieste a `/api` sono inoltrate a `:3001` dal proxy di
Vite, quindi il browser parla con una sola origin e non incontra CORS.

## Comandi

| Comando                     | Cosa fa                                                              |
| --------------------------- | -------------------------------------------------------------------- |
| `npm run dev`               | server di sviluppo su `:3000`                                        |
| `npm run build`             | genera le rotte, typecheck, build in `dist/`                         |
| `npm run preview`           | serve `dist/` — **è qui che si verifica l'installabilità della PWA** |
| `npm run typecheck`         | genera le rotte e lancia `tsc --noEmit`                              |
| `npm test`                  | Vitest (`npm run test:watch` per il ciclo di sviluppo)               |
| `npm run lint` / `lint:fix` | ESLint                                                               |
| `npm run format`            | Prettier                                                             |
| `npm run api:generate`      | rigenera i tipi dell'API dallo spec del backend                      |

Il pre-commit (husky + lint-staged) esegue `prettier --write` e poi `eslint --fix` sui
file in stage.

## Contratto API

I tipi delle richieste e delle risposte **si generano**, non si scrivono
(`docs/adr/ADR-002-contratto-api-generato.md`):

```bash
# con il backend acceso su :3001
npm run api:generate
```

`src/lib/api/schema.d.ts` è committato: la build non dipende da un backend acceso, e il
`git diff` di quel file mostra esattamente cosa l'API ha cambiato.

> Rigeneralo a ogni cambiamento del backend: il typecheck ti dirà cosa si è rotto.

## Struttura

```
public/          favicon e icone PWA
src/
  routes/        una rotta per file (TanStack Router, file-based)
  components/    componenti condivisi, senza logica di dominio
  features/      un dominio per cartella: auth/, profile/
  lib/api/       client generato + normalizzazione degli errori
  styles/        Tailwind 4, token in @theme — tema dark unico
docs/            PROJECT_CONTEXT, MILESTONE_TRACKER, adr/
```

## Documentazione

- `CLAUDE.md` — regole di lavoro nel repo
- `docs/PROJECT_CONTEXT.md` — visione, principio di design, confini
- `docs/MILESTONE_TRACKER.md` — stato reale e prossimi passi
- `docs/adr/` — decisioni architetturali
- `src/lib/api/README.md` — come si rigenera e si usa il client
