# `src/lib/api` — contratto con il backend

Il backend è la **fonte di verità dei tipi**. Qui non si scrivono tipi di
richiesta o risposta a mano: si rigenerano.
Decisione e motivazioni: `docs/adr/ADR-002-contratto-api-generato.md`.

## File

| File          | Cosa è                                                   | Si modifica a mano?        |
| ------------- | -------------------------------------------------------- | -------------------------- |
| `schema.d.ts` | output di `openapi-typescript`, committato               | **No**, viene sovrascritto |
| `client.ts`   | istanza `openapi-fetch` + `unwrap()` + innesto del token | Sì                         |
| `errors.ts`   | `ApiError` e formato errori di `API_CONVENTIONS.md`      | Sì                         |

## Rigenerare

```bash
# il backend deve essere in ascolto su :3001
npm run api:generate
git add src/lib/api/schema.d.ts
```

Se `schema.d.ts` cambia, **il typecheck è la review**: `npm run typecheck`
mostra esattamente quali chiamate il backend ha rotto. Un errore di
compilazione qui è il meccanismo che vogliamo, non un fastidio da aggirare
con un `as`.

## Come si chiama una rotta

```ts
import { api, unwrap } from '@/lib/api/client';

const profile = await unwrap(api.GET('/api/public/v1/profile'));
```

`unwrap()` lancia un `ApiError` su qualsiasi status >= 400, così l'errore
arriva a TanStack Query invece di restare in un `data` che nessuno controlla.

## Stato

`schema.d.ts` è l'output reale di `openapi-typescript`, generato dallo spec
OpenAPI 3.1 del backend. Copre auth, profile, clan, squad e tornei.

## Cosa il compilatore NON cattura

I tipi generati fermano un campo **mancante** o di **tipo sbagliato** nel corpo
di una richiesta, e un percorso inesistente. **Non** fermano un campo **in
eccesso**: TypeScript non applica il controllo sulle proprietà superflue quando
l'oggetto attraversa un parametro generico, come qui.

In pratica: un form che continua a inviare un campo tolto dal contratto
compila. Se ne accorgono la review e i test, non `tsc`.
