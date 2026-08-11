# `features/clans` — clan e squad

Un dominio solo, una cartella sola. Nel backend clan e squad stanno insieme
(`ADR-003-clan-squad`, `ADR-005-membership`) e una squad non esiste fuori dal clan
che la contiene: dividerli in due feature spaccherebbe un dominio per simmetria.

## Cosa c'è

`queries.ts` — sola lettura, FE-M2a:

| Hook / funzione           | Rotta                   | Note                                                                   |
| ------------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `useClans(page, limit)`   | `GET /clans`            | `page` e `limit` sono gli **unici** parametri che il contratto accetta |
| `useClan(clanId)`         | `GET /clans/{clanId}`   | `400` id malformato, `404` inesistente: distinti di proposito          |
| `useSquad(squadId)`       | `GET /squads/{squadId}` | l'unica lettura di una squad                                           |
| `pageCount(total, limit)` | —                       | mai `0`: una lista vuota è «pagina 1 di 1»                             |

Le chiavi di cache (`clanKeys`, `squadKeys`) sono scritte per esteso qui, non generate:
è la ragione per cui `ADR-002` sceglie `openapi-fetch` invece di un generatore di hook.
Sono gerarchiche — `['clans']` invalida il dominio, `['clans', 'list']` gli elenchi,
`['clans', 'detail', id]` un clan — perché FE-M2b dovrà invalidare dopo ogni scrittura.

## Cosa il contratto **non** offre (aperto verso il backend)

1. **Le squad di un clan non sono ottenibili.** `GET /clans/{clanId}/squads` non
   esiste (il percorso ha solo la `POST`), `Clan` non le contiene, e l'unica lettura
   è per id singolo — che nessuna rotta fornisce. Per questo il dettaglio clan **non**
   elenca le sue squad, e non c'è un riquadro che se ne scusa: una funzionalità
   assente non è uno stato vuoto.
2. **Gli id di profilo non si risolvono in nomi.** `ownerId`, `leaderId`, `members[]`
   e `pending[].playerId` sono id; `/profile` è il profilo di chi ha il token e non
   esiste una lettura per id. Le pagine mostrano gli id, che è ciò che si ha.
3. **Le rotte sono autenticate.** L'intera API sta sotto la `security` globale: le
   uniche pubbliche sono le tre di auth e le due GET dei tornei. Se elenco e dettaglio
   clan diventeranno pubblici, i file di rotta si spostano da `src/routes/_auth/clans/`
   a `src/routes/clans/` e **gli URL non cambiano** — `_auth` è un layout pathless.

## Deciso altrove, da non reinventare qui

- **La UI mostra le regole di dominio, non le replica.** Chi può entrare, chi può
  invitare, se il cooldown è scaduto: decide il backend. Il client non ricalcola un
  `canJoin` in locale — al massimo spiega prima ciò che il backend rifiuterà dopo.
- **La piattaforma è un filtro suggerito, mai un vincolo client.** È un attributo
  strutturale della squad (`ADR-006` D5) e decide l'eligibilità ai tornei, ma non è il
  frontend a impedire un'azione per piattaforma.
- **Niente real-time.** I `pending` si aggiornano al refetch: il backend non ha né
  WebSocket né SSE.

## Rimandato a FE-M2b

Creazione di clan e squad, inviti, richieste, accettazione e rifiuto, uscita, kick,
trasferimento della leadership, e gli errori di dominio a UI — fra cui il `409` di
cooldown, per il quale `lib/api/errors.ts` espone già `cooldownUntilFrom()`.
