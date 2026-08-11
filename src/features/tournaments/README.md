# `features/tournaments` — tornei

Le pagine vetrina del go-to-market: elenco e dettaglio sono **pubblici** nel contratto
(`security: []`), e un link condiviso deve aprirsi senza login (`ADR-001`).

## Cosa c'è — FE-M3a, sola lettura

| Hook / funzione                        | Rotta                   | Note                                                      |
| -------------------------------------- | ----------------------- | --------------------------------------------------------- |
| `useTournaments(page, filters, limit)` | `GET /tournaments`      | **pubblica**; `page`, `limit`, `status`, `game` — e basta |
| `useTournament(id)`                    | `GET /tournaments/{id}` | **pubblica**; `400` id malformato, `404` inesistente      |
| `STATUS_LABELS`, `PRIZE_SCHEME_LABELS` | —                       | `Record` sull'unione: **esaustivi per costruzione**       |
| `ticketPriceLabel(n)`                  | —                       | `0` → «Gratuito», non «0 token»                           |
| `squadLabel(id)`                       | —                       | forma corta di un id, in mancanza di un nome (vedi sotto) |

`Bracket.tsx` è il componente del tabellone, **puro**: prende i nodi e li rende, zero
fetch e zero import di query. La logica di disposizione sta in `bracket-layout.ts`
(`groupByRound`, `currentRoundIndex`, `isBye`), separata perché è fatta di funzioni su
dati — si prova senza montare niente, e un modulo che esporta anche non-componenti
perderebbe il fast refresh.

## Il buco: i partecipanti non hanno un nome

`participants[].squadId` e i nodi del bracket (`squadA`, `squadB`, `winner`) portano
**solo id**. Nella risposta di un torneo l'unico `name` è quello del torneo stesso —
verificato sullo spec e su una risposta vera di `:3001`.

E non si può rimediare dal client: `GET /squads/{id}` è **autenticata**, quindi su una
pagina pubblica non c'è modo di risolverli. Si mostra `…aa1111` — gli ultimi sei
caratteri — con l'id intero nel `title`: ventiquattro esadecimali in una casella di
tabellone occupano la colonna senza dire niente, ma il dato non va nascosto.

`Bracket` accetta una prop `labelFor` proprio per questo: il giorno che il backend darà i
nomi, cambia il chiamante e non il componente.

## Scelte da conoscere

- **Niente linee di connessione fra le colonne**, rinuncia dichiarata per la v1:
  disegnarle in SVG vuol dire misurare le posizioni dopo il layout e ridisegnare a ogni
  scroll e ridimensionamento, per un'informazione che l'adiacenza e l'ordine già danno.
  Si riapre con l'identità visiva.
- **Si parte dal round corrente**, non dal primo: il primo turno con un match non
  `completed`, o la finale se è tutto finito. Chi apre il tabellone dal telefono vuole
  sapere dove siamo, non ripercorrere la storia. Lo scorrimento è in `useLayoutEffect`,
  così la colonna è già in posizione al primo fotogramma e non si vede il salto.
- **I nomi dei turni si derivano dalla distanza dalla fine**: l'ultimo è la finale che sia
  il terzo o il sesto round. Oltre i quarti si ricade su «Round N».
- **Un bye non è un match**: un nodo con un solo partecipante al primo turno si rende come
  «riposo», non come un incontro con uno slot vuoto — quello sarebbe un avversario che
  chi legge si metterebbe a cercare.
- **Gli stati non sono affidati al colore**: il vincitore ha peso, bordo e la parola
  «vincitore» letta dai lettori di schermo; lo stato dell'incontro è testo.

## Filtri: due normalizzazioni, non una

I filtri stanno nell'indirizzo — è il punto della pagina. Ma **TanStack Router conserva i
parametri sconosciuti** nella search invece di sostituirla con ciò che `validateSearch`
restituisce: verificato, con `?status=pippo` il valore grezzo arrivava fino alla query. E
il backend risponde **`400`** a un `status` che non conosce, cioè esattamente l'errore a
schermo che la normalizzazione doveva evitare.

Quindi si normalizza **anche al punto d'uso**, nel componente. I valori ignoti restano
nell'URL — riscrivere l'indirizzo di chi arriva sarebbe peggio — ma non superano il
confine verso l'API.

## Ancora da fare — FE-M3b

Azioni del Creator e del leader (creare, aprire le iscrizioni, iscrivere una squad,
ritirarsi, avviare, annullare), inserimento e correzione dei risultati, assegnazione degli
arbitri, e lo **storico eventi** (`GET /tournaments/{id}/events`, l'unica rotta
`tournaments` autenticata) — dove `payout_anomaly` va reso come **alert senza azioni**:
la risoluzione è amministrativa, e un bottone accanto prometterebbe un rimedio che il
frontend non ha.
