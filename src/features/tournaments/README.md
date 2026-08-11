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

## Le scritture — FE-M3b

`mutations.ts`: le otto POST del contratto, tutte **pessimistiche**, più
`useTournamentEvents`. `actions.tsx` ha i comandi del creatore e quelli di chi partecipa,
`MatchActions.tsx` i risultati, `EventLog.tsx` la cronaca.

**Chi può cosa, dai fatti del dato:**

| Fatto                                        | Cosa abilita                                       |
| -------------------------------------------- | -------------------------------------------------- |
| `creatorId === profile.id`                   | gestione: apri iscrizioni, avvia, annulla, arbitri |
| `refereeIds` **vuoto** e sei il creatore     | registrare e correggere i risultati                |
| `refereeIds` ti contiene                     | registrare e correggere i risultati                |
| sessione qualsiasi, torneo in `registration` | iscrivere e ritirare la propria squad              |
| creatore **o** arbitro                       | leggere lo storico                                 |

La riga più importante è la seconda: **assegnare il primo arbitro toglie al creatore** la
possibilità di inserire risultati (`ADR-006` D8), e da quel momento riceve `403` anche sui
propri tornei. È un fatto (`refereeIds.length`), non una regola indovinata, e la pagina lo
dice **prima** — scoprirlo dopo, con un rifiuto sul proprio torneo, sarebbe incomprensibile.

**Stati e comandi.** Uno stato in cui un'azione non può riuscire la fa **sparire**: `start`
non compare su un torneo `draft`, `annulla` non compare su uno `completed`. Un comando che
il backend rifiuterebbe _sempre_ è una promessa falsa. Ma dentro lo stato giusto l'azione si
mostra e a decidere è il backend — è la differenza fra «impossibile» e «forse no».

**Conferma a due passi** dove non si torna indietro o dove si muove denaro: avvio,
annullamento, iscrizione a pagamento, ritiro, registrazione e correzione di un risultato.
Aprire le iscrizioni no: non muove niente e si annulla annullando il torneo.

**`matchRef` è `round-matchIndex`** (`^[0-9]{1,3}-[0-9]{1,3}$`), composto da `matchRefOf()`
in un punto solo — è l'unico posto dove l'ordine dei due numeri si può sbagliare.
Confermato sui dati veri: `POST .../matches/1-0/result`.

## Due cose che il contratto non dice

1. **Con quale squad ci si iscrive?** `register` vuole uno `squadId` e non esiste nessuna
   rotta «le mie squad»: né un filtro su `/squads`, né un elenco dentro il profilo. Il
   campo accetta l'id incollato e lo dice. Preferenza dichiarata al backend: una lettura
   delle squad di cui si è leader, o l'embedding nel profilo.
2. **Il ritiro rimborsa?** Il contratto **tace**. `ticket_refund` esiste fra i tipi di
   `LedgerTransaction`, quindi il rimborso è un concetto del ledger, ma nessuna descrizione
   lo lega a `withdraw` o a `cancel`. Le conferme quindi **non promettono e non negano**:
   rimandano all'assistenza. Domanda aperta nel tracker.

## `prizePool` su un torneo concluso vale `0`

Non è un bug, ed è la risposta al dubbio lasciato aperto da FE-M3a: `prizePool` è la
proiezione dell'**escrow**, e quando la finale si decide il backend paga e l'escrow si
svuota. Verificato: montepremi 20 → `prize_payout` di 18 al vincitore, 2 di fee, `prizePool`
a 0. La pagina non scrive «Montepremi: 0 token» sotto un torneo concluso — direbbe che non
c'era niente in palio: scrive «Assegnato ai vincitori». L'importo esatto non è leggibile da
qui (sta nell'evento `completed`, riservato) e non si inventa.

## Ancora da fare

Upload dello screenshot e vista Referee per le dispute (dipendono da **M5** del backend);
calendario e aggiornamenti in tempo reale (il backend non ha né WebSocket né SSE).
