# `features/profile` — intento

**Vuota di proposito.** Il contenuto nasce con FE-M1.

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

## Decisioni ancora aperte

- se il profilo si carica una volta all'avvio (query condivisa) o per pagina;
- quali campi sono modificabili dall'utente e quali solo da un Admin;
- avatar e upload immagini: **non** ci sono rotte per farlo, oggi.
