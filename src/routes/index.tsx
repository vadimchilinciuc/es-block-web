import { Link, createFileRoute } from '@tanstack/react-router';

import { FIRST_PAGE } from '@/features/clans/queries';

export const Route = createFileRoute('/')({
  component: Home
});

/**
 * Segnaposto di scaffolding: esiste per dimostrare che router, tema e build
 * funzionano. La prima schermata vera è l'auth di FE-M1.
 */
function Home() {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-widest text-brand">
          Scaffolding
        </p>
        <h1 className="text-3xl font-bold tracking-tight">ES-BLOCK</h1>
        <p className="text-muted">
          Tornei esports: iscrizioni, bracket, risultati. Questa è una pagina
          segnaposto: la prima funzionalità è l&apos;autenticazione (FE-M1).
        </p>
      </header>

      <ul className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 text-sm">
        <li className="flex items-center justify-between gap-4">
          <span className="text-muted">Router</span>
          <span className="font-medium">TanStack Router</span>
        </li>
        <li className="flex items-center justify-between gap-4">
          <span className="text-muted">Dati</span>
          <span className="font-medium">TanStack Query</span>
        </li>
        <li className="flex items-center justify-between gap-4">
          <span className="text-muted">Contratto API</span>
          <span className="font-medium">generato da OpenAPI</span>
        </li>
      </ul>

      {/* Entrambe pubbliche: si aprono senza sessione, ed è il punto —
          sono le pagine che si condividono per link (`ADR-001`). */}
      <div className="flex flex-col gap-2">
        <Link
          to="/tournaments"
          search={{ page: FIRST_PAGE }}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 py-2 font-medium text-fg"
        >
          Guarda i tornei
        </Link>

        <Link
          to="/clans"
          search={{ page: FIRST_PAGE }}
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface px-4 py-2 font-medium text-fg"
        >
          Sfoglia i clan
        </Link>
      </div>

      <p className="text-xs text-muted">
        Stato e prossimi passi: <code>docs/MILESTONE_TRACKER.md</code>
      </p>
    </section>
  );
}
