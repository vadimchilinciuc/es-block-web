# ADR-000 — Template

> Copia questo file in `docs/adr/ADR-NNN-titolo-breve.md`, con `NNN` progressivo, e
> compila. Cancella le righe di istruzione (quelle citate come questa) prima di
> committare.
>
> **Quando serve un ADR:** quando la decisione è costosa da invertire, vincola altre
> scelte, o qualcuno tra sei mesi si chiederà «perché è fatto così». Scegliere il nome di
> una variabile non è un ADR; scegliere il database lo è.
>
> **Un ADR si scrive prima di implementare**, non dopo per giustificare.

- **Stato:** proposta | accettata | superata da ADR-NNN | rifiutata
- **Data:** AAAA-MM-GG
- **Decisori:** chi ha deciso
- **Milestone di attuazione:** quale voce di `docs/MILESTONE_TRACKER.md` chiude
- **Supera:** ADR-NNN, se questa decisione ne sostituisce una precedente
- **Emendamenti:** elenco, con data, se la decisione è stata modificata dopo

---

## Contesto

> Qual è la situazione che impone una decisione? Fatti, non opinioni.
>
> Includi: lo stato attuale del codice per la parte rilevante, il vincolo che stringe
> (tecnico, di prodotto, di tempo), e cosa succede se non si decide nulla.
>
> Se la decisione nasce da un problema concreto già osservato, descrivilo con i dettagli
> che lo rendono verificabile: file, comportamento, errore.

---

## Decisione

> Cosa si è deciso, in forma affermativa e al presente: «si usa X», non «si potrebbe
> usare X».
>
> Numera i punti se la decisione ne contiene più di uno (D1, D2, …): rende citabili le
> singole parti in un futuro emendamento.

### D1 — …

### D2 — …

### Cosa questa decisione NON autorizza

> Il confine esplicito. È la parte che invecchia meglio: elenca ciò che qualcuno
> potrebbe ragionevolmente dedurre da questa decisione e che invece resta fuori scope.

---

## Alternative considerate

> Una sezione per alternativa, anche per quelle scartate rapidamente. Un ADR con una
> sola alternativa considerata è un ADR che non ha considerato nulla.

### Alternativa A — …

- **In sintesi:** …
- **A favore:** …
- **Contro:** …
- **Perché scartata:** …

### Alternativa B — …

- **In sintesi:** …
- **A favore:** …
- **Contro:** …
- **Perché scartata:** …

### Non fare nulla

> Sempre da valutare esplicitamente. A volte è la risposta giusta.

- **Cosa comporta:** …
- **Perché scartata (o accettata):** …

---

## Conseguenze

### Positive

> Cosa diventa possibile, o più semplice, grazie a questa decisione.

### Negative e costi accettati

> Cosa diventa più difficile o più costoso. Sii specifico: «più complessità» non è una
> conseguenza, «serve un secondo processo da monitorare in produzione» sì.

### Impatto sul codice

> File, moduli e contratti toccati. Migrazioni o breaking change per i consumatori
> dell'API. Se il frontend PWA esiste già al momento della decisione, dichiara se ne è
> impattato.

### Debito accettato consapevolmente

> Cosa si rimanda, e a quale condizione lo si riprende. Un debito senza condizione di
> rientro è un debito dimenticato.

---

## Verifica

> Come si constata che la decisione è stata effettivamente attuata, e che regge.
>
> Test automatici, controlli strutturali, criteri osservabili. Se la decisione non è
> verificabile in alcun modo, probabilmente è troppo vaga per essere un ADR.

- [ ] …
- [ ] …

---

## Riferimenti

> Link a documentazione, issue, discussioni, benchmark, ADR correlati.
