# `features/wallet` — il portafoglio

Nato in **FE-M3b** per un bisogno preciso: mostrare il saldo accanto al prezzo di un
biglietto, prima che qualcuno lo paghi. **Non c'è una pagina wallet** — quella è FE-M4.

Sta in una cartella sua e non dentro `tournaments` perché il portafoglio non è dei tornei:
è della persona. FE-M4 ci costruisce sopra senza spostare niente.

## Cosa c'è

| Elemento               | Rotta         | Note                                                |
| ---------------------- | ------------- | --------------------------------------------------- |
| `useWallet(options)`   | `GET /wallet` | autenticata; `enabled` per non chiederla da anonimo |
| `walletKeys.all`       | —             | invalida il portafoglio intero, dopo ogni movimento |
| `walletKeys.detail(…)` | —             | una chiave per pagina di movimenti                  |
| `<Balance />`          | —             | «Il tuo saldo: N token», solo con sessione          |

**Perché `detail(page, limit)` e non `balance`.** `GET /wallet` è **una sola risorsa** che
porta il saldo _e_ una pagina di movimenti: non ci sono due rotte da distinguere, e saldo e
movimenti cambiano insieme. Una chiave `balance` separata avrebbe promesso una granularità
che il contratto non offre.

`<Balance />` non mostra `0` mentre carica, e non mostra uno scheletro: non mostra niente.
Un numero sbagliato per un istante, accanto a un bottone che muove denaro, è peggio di un
numero assente.

## Quando il saldo si rilegge

Dopo **iscrizione** e **ritiro** a un torneo, e dopo l'**annullamento** di un torneo: sono
i punti in cui il denaro si muove per mano di chi sta guardando. L'invalidazione sta in
`features/tournaments/mutations.ts`, accanto alla mutation che l'ha causata.

**Non** dopo la registrazione di un risultato. Il payout lo fa il backend quando la finale
si decide, ma a registrarlo è chi arbitra — e il saldo che cambia è quello dei **vincitori**,
non il suo. Chi ha la pagina del wallet aperta lo vedrà al proprio refetch (FE-M4).

Verificato su `:3001` durante FE-M3b: torneo da 10 token a testa, due iscritti,
`prizePool` 20 → il vincitore incassa **18** (`prize_payout`) e 2 restano di fee alla
piattaforma. Il saldo del vincitore passa da 90 a 108 senza che nessuno lo abbia chiesto
dal client.

## Cosa resta a FE-M4

La pagina del portafoglio con l'elenco dei movimenti paginato, le etichette italiane dei
sei tipi di `LedgerTransaction`, e la lettura del `409 insufficient-funds` fuori dai tornei.
Le classifiche e la carriera sono un'altra feature: il wallet è privato, la progression è
pubblica, e restano due regimi distinti (vedi il tracker).
