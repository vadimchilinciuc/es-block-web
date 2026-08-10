# `features/profile` — intento

**Stato (FE-M1b).** La cartella ha il suo primo contenuto: `queries.ts` — lettura,
aggiornamento e cancellazione del profilo, con `PROFILE_QUERY_KEY` come chiave stabile.
La pagina è `src/routes/_auth/profile.tsx`, i flussi sono in
`src/test/profile-flow.test.tsx`.

## Cosa ci va

Lettura e modifica del profilo dell'utente autenticato. Rotte già presenti nel
backend (`ES-BLOCK-FASTIFY/src/routes/api/public/v1/profile/`):

| Rotta                           | Note                                                       |
| ------------------------------- | ---------------------------------------------------------- |
| `GET /api/public/v1/profile`    | profilo di chi ha in mano il token: nessun id nel percorso |
| `PUT /api/public/v1/profile`    | aggiornamento parziale; **`409`** se l'email è già in uso  |
| `DELETE /api/public/v1/profile` | `204`, senza corpo                                         |

## Vincoli che valgono da subito

- `/profile` è una risorsa **singleton**: è il profilo del chiamante, e non
  esiste una variante «profilo di un altro utente» da questo percorso
  (`API_CONVENTIONS.md` §3).
- La cancellazione dell'account è irreversibile: serve una conferma esplicita,
  non un bottone che agisce al primo tap.
- I ruoli (`Player`, `Creator`, `Referee`, `Admin`) sono un array sul profilo
  (`ADR-002` del backend): un utente può averne più di uno, e la UI non deve
  assumere che ne abbia esattamente uno.
- **`avatar`, `platforms` e `social` sono opzionali** nel contratto, perché il
  signup non li chiede: un profilo appena creato non li ha. Ogni vista che li
  mostra deve avere uno stato «non impostato» — non un'immagine rotta o un
  array vuoto reso come se fosse una scelta dell'utente.
- La chiave del profilo è `id`, non `_id`.
- **Il `409` su `PUT` è un conflitto sul campo email**, non un errore generico: va
  mostrato sul campo, non in testa al form. È l'unico caso in cui un salvataggio
  di profilo fallisce per colpa di un dato altrui.

## Decisioni prese in FE-M1b

- **Il `200` del `PUT` aggiorna la cache con `setQueryData`**, non con
  un'invalidazione: la risposta porta il profilo intero, e un refetch chiederebbe al
  backend un dato che ha appena finito di mandare.
- **Il `409` del `PUT` si mostra sul campo email.** Il backend non lo accompagna con
  `details`, quindi l'associazione al campo la fa la pagina — ed è il caso documentato
  qui sopra.
- **Campi vuoti omessi dal `PUT`**: `avatar` vuole `minLength: 1` e `platforms`
  `minItems: 1`, quindi mandarli vuoti «per completezza» tornerebbe indietro come `400`.
  I social vuoti si mandano invece come `null`, che è il modo in cui il contratto li
  cancella. **Conseguenza da sapere**: oggi non c'è modo di _cancellare_ un avatar già
  impostato, solo di sostituirlo.
- **Cancellazione dell'account**: conferma a due passi in pagina, non `window.confirm`
  (non è stilabile, e in una PWA installata sembra un errore di sistema).

## Decisioni ancora aperte

- se il profilo si carica una volta all'avvio (query condivisa) o per pagina;
- quali campi sono modificabili dall'utente e quali solo da un Admin;
- avatar e upload immagini: **non** ci sono rotte per farlo, oggi — il campo accetta un
  URL, che è tutto ciò che il contratto permette.
