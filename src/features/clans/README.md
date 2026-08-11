# `features/clans` — clan e squad

Un dominio solo, una cartella sola. Nel backend clan e squad stanno insieme
(`ADR-003-clan-squad`, `ADR-005-membership`) e una squad non esiste fuori dal clan
che la contiene: dividerli in due feature spaccherebbe un dominio per simmetria.

## Cosa c'è

`queries.ts` — letture, FE-M2a:

| Hook / funzione                  | Rotta                        | Note                                                                   |
| -------------------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| `useClans(page, limit)`          | `GET /clans`                 | **pubblica**; `page` e `limit` sono gli **unici** parametri accettati  |
| `useClan(clanId)`                | `GET /clans/{clanId}`        | **pubblica**; `400` id malformato, `404` inesistente: distinti apposta |
| `useClanSquads(clanId, page, …)` | `GET /clans/{clanId}/squads` | **pubblica** e paginata; dà `SquadSummary`, mai persone                |
| `useSquad(squadId)`              | `GET /squads/{squadId}`      | **autenticata**: qui ci sono `members` e `pending`                     |
| `displayName(persona)`           | —                            | `username` se c'è, altrimenti l'`userId`: mai una riga vuota           |
| `pageCount(total, limit)`        | —                            | mai `0`: una lista vuota è «pagina 1 di 1»                             |

Le chiavi di cache (`clanKeys`, `squadKeys`) sono scritte per esteso qui, non generate:
è la ragione per cui `ADR-002` sceglie `openapi-fetch` invece di un generatore di hook.
Sono gerarchiche — `['clans']` invalida il dominio, `['clans', 'list']` gli elenchi,
`['clans', 'detail', id]` un clan — perché FE-M2b dovrà invalidare dopo ogni scrittura.
Le squad di un clan stanno **sotto** la chiave di quel clan
(`['clans', 'detail', id, 'squads', …]`): invalidare il clan invalida anche le sue squad,
che è quasi sempre ciò che si vuole dopo una scrittura.

`mutations.ts` — scritture, FE-M2b. Otto, tutte sul client generato:

| Hook                           | Rotta                                   | Invalida                           |
| ------------------------------ | --------------------------------------- | ---------------------------------- |
| `useCreateClan()`              | `POST /clans`                           | `clanKeys.lists`                   |
| `useCreateSquad(clanId)`       | `POST /clans/{clanId}/squads`           | `clanKeys.detail` (copre le squad) |
| `useInviteToSquad(squadId)`    | `POST /squads/{id}/invite`              | squad **e** clan                   |
| `useRequestToJoin(squadId)`    | `POST /squads/{id}/request`             | squad **e** clan                   |
| `useRespondToPending(squadId)` | `POST /squads/{id}/respond`             | squad **e** clan                   |
| `useLeaveSquad(squadId)`       | `POST /squads/{id}/leave`               | squad **e** clan                   |
| `useKickFromSquad(squadId)`    | `POST /squads/{id}/kick`                | squad **e** clan                   |
| `useTransferLeadership(id)`    | `POST /squads/{id}/transfer-leadership` | squad **e** clan                   |

**Perché anche il clan, sempre.** `SquadSummary.membersCount` vive in
`['clans','detail',id,'squads',…]`, che sta _sotto_ la chiave del clan e non sotto quella
della squad: invalidare `squadKeys.detail` non la sfiora. Si invalidano entrambe anche per
le azioni che il conteggio non lo toccano, perché distinguere caso per caso vorrebbe dire
scrivere qui quali azioni cambiano la composizione di una squad — cioè una regola di
dominio, che è esattamente ciò che non va replicato lato client.

`errors.ts` — `membershipErrorMessage()`: l'**unico** messaggio riscritto lato client è
il cooldown, perché il backend manda la data in ISO dentro un `message` altrimenti
corretto. Tutto il resto è il testo del backend, che è già in italiano.

## Le scritture, in breve

- **Pessimistiche**: nessun optimistic update. A successo si invalida, a errore si mostra.
- **Il ruolo si deriva dai fatti**: `profile.id === leaderId` per il leader,
  `=== ownerId` per il proprietario del clan, la presenza in `members` per il membro. Non
  esistono ruoli calcolati altrove.
- **Le regole restano al backend**: «chiedi di entrare» si vede anche a chi è in cooldown,
  e l'uscita si offre anche al leader. Un'azione nascosta per una regola che il client non
  conosce è una strada tolta senza spiegazione.
- **Conferma a due passi** per espulsione, uscita e passaggio di leadership
  (`components/ConfirmAction.tsx`). Le altre partono al click: nessuna è irreversibile.

## Il breaking dell'11/08, recepito

`Squad.members` e `Squad.pending` non sono più elenchi di id nudi: ogni voce è
`{ userId, username? }`, e in `pending` anche `type` e `at`. Il vecchio `playerId` non
esiste più. La rigenerazione ha rotto il typecheck in cinque punti della pagina squad —
è il modo in cui `ADR-002` vuole che un cambio di contratto si manifesti — e ciascuno è
stato chiuso adattando la pagina, non il tipo.

Due conseguenze che restano vere:

- **`username` è opzionale.** Il backend lo omette quando non risolve il profilo, invece
  di inventare un valore: si passa sempre da `displayName()`, mai da `entry.username`
  diretto.
- **`leaderId` è rimasto una stringa.** Il nome del leader vive dentro `members`: lo si
  marca incrociando gli `userId`, e il contratto non duplica un `leaderUsername` —
  sarebbe la stessa informazione scritta due volte, con due occasioni di divergere.

## Cosa il contratto **non** offre (aperto verso il backend)

1. **Gli id di profilo non si risolvono ancora tutti in nomi.** `members[]` e
   `pending[]` ora portano lo `username`, ma `Clan.ownerId` no: resta un id a schermo
   nel dettaglio clan. `GET /players/{userId}` (`PlayerCard`) esiste ed è pubblica —
   la pagina che la usa è però ancora da costruire, e si decide con FE-M4.
2. **Non c'è una ricerca utenti, e serve per invitare.** `POST /squads/{id}/invite`
   vuole un `playerId` di 24 esadecimali, e nessuna rotta trova una persona per nome:
   `GET /players/{userId}` risolve un id, non lo cerca. Il form accetta l'id
   **incollato** e lo dice nell'aiuto del campo, ma di fatto invitare qualcuno oggi
   vuol dire farsi mandare il proprio id da lui. Preferenza dichiarata: una
   `GET /players?username=…`, anche solo per corrispondenza esatta.

## Dove vivono le pagine, e perché

Elenco e dettaglio clan stanno in `src/routes/clans/`, **fuori** dal gate: le rotte sono
pubbliche nel contratto e i clan sono vetrina, come i tornei (`ADR-001`, link
condivisibili). Il dettaglio squad resta in `src/routes/_auth/squads/`, e non è
un'incoerenza: `SquadSummary` dice **quante** persone ci sono in una squad, `Squad` dice
**quali** — una vetrina e un elenco di persone non hanno lo stesso regime.

Lo spostamento **non ha cambiato gli URL**: `_auth` è un layout pathless.

## Deciso altrove, da non reinventare qui

- **La UI mostra le regole di dominio, non le replica.** Chi può entrare, chi può
  invitare, se il cooldown è scaduto: decide il backend. Il client non ricalcola un
  `canJoin` in locale — al massimo spiega prima ciò che il backend rifiuterà dopo.
- **La piattaforma è un filtro suggerito, mai un vincolo client.** È un attributo
  strutturale della squad (`ADR-006` D5) e decide l'eligibilità ai tornei, ma non è il
  frontend a impedire un'azione per piattaforma.
- **Niente real-time.** I `pending` si aggiornano al refetch: il backend non ha né
  WebSocket né SSE.

## Ancora aperto

- **Storico di membership**: nel backend è una serie di eventi append-only
  (`MembershipEvent`), non uno stato. La UI dovrà mostrarlo come cronologia, e non c'è.
- **Sciogliere una squad** non ha una rotta: si scioglie uscendo come ultimo membro.
- **Modifica e cancellazione di un clan** (`PUT` / `DELETE /clans/{clanId}`) sono nel
  contratto ma non hanno pagina: cosa succede alle squad di un clan cancellato è una
  decisione di prodotto che nessuno ha preso.
- **Ruoli dentro il clan** — chi può invitare, chi può sciogliere — da definire con il
  backend.
