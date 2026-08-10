import type { ReactNode } from 'react';

/**
 * Il messaggio in testa a un form: ciò che non appartiene a nessun campo.
 *
 * Ci finiscono il `401` del login (che non deve mai puntare a un campo, pena
 * rivelare quale dei due è sbagliato) e gli errori senza `details`. Un errore
 * che riguarda un campo preciso non passa di qui: va sotto il campo, con
 * `FormField`.
 */
export function FormAlert({
  tone = 'danger',
  children
}: {
  tone?: 'danger' | 'success';
  children: ReactNode;
}) {
  return (
    <p
      // `alert` interrompe il lettore di schermo: è corretto qui, perché il
      // messaggio compare come esito di un'azione appena compiuta.
      role="alert"
      className={`rounded-md border px-3 py-2 text-sm ${
        tone === 'danger'
          ? 'border-danger/40 bg-danger/10 text-danger'
          : 'border-success/40 bg-success/10 text-success'
      }`}
    >
      {children}
    </p>
  );
}
