import { Button } from '@/components/Button';

/**
 * Un'azione distruttiva chiesta due volte.
 *
 * Il pattern nasce dal `DELETE /profile` di FE-M1b, dove era scritto in linea:
 * qui diventa un componente perché la pagina squad lo usa tre volte — espelli,
 * lascia, trasferisci la leadership — e tre copie dello stesso `useState`
 * divergono alla prima modifica.
 *
 * **In pagina, non in un `window.confirm`**: quello non è stilabile, non è
 * raggiungibile allo stesso modo da tastiera su tutti i browser, e in una PWA
 * installata sembra un errore di sistema più che una domanda dell'app.
 *
 * Chi apre la conferma **non** la possiede: lo stato sta nel chiamante
 * (`open`/`onOpen`), così una pagina con più azioni può tenerne aperta una
 * sola. Aprire la seconda chiude la prima, che è il modo più semplice di non
 * lasciare in giro conferme dimenticate su azioni irreversibili.
 */
export interface ConfirmActionProps {
  /** Il comando in stato di riposo, es. «Espelli». */
  label: string;
  /** La domanda, esplicita su cosa accadrà. */
  question: string;
  /** Il comando che esegue, es. «Sì, espelli». */
  confirmLabel: string;
  pending?: boolean;
  pendingLabel?: string;
  open: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmAction({
  label,
  question,
  confirmLabel,
  pending = false,
  pendingLabel,
  open,
  onOpen,
  onCancel,
  onConfirm
}: ConfirmActionProps) {
  if (!open) {
    return (
      <Button tone="danger" onClick={onOpen}>
        {label}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-fg">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button tone="danger" onClick={onConfirm} disabled={pending}>
          {pending && pendingLabel !== undefined ? pendingLabel : confirmLabel}
        </Button>
        <Button tone="ghost" onClick={onCancel}>
          Annulla
        </Button>
      </div>
    </div>
  );
}
