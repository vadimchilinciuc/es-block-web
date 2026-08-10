import { createFileRoute } from '@tanstack/react-router';

/**
 * Protetta per collocazione: sta sotto `_auth/`, quindi il gate del layout ha
 * già verificato la sessione prima che questo componente esista. Nessun
 * controllo da ripetere qui.
 */
export const Route = createFileRoute('/_auth/profile')({
  component: ProfilePlaceholder
});

function ProfilePlaceholder() {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Profilo</h1>
      <p className="text-muted">
        TODO FE-M1b: lettura e modifica del profilo (`GET`/`PUT /profile`).
        Questa pagina è raggiungibile solo a sessione aperta.
      </p>
    </section>
  );
}
