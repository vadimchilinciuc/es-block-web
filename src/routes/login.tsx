import { createFileRoute, redirect } from '@tanstack/react-router';

import { safeRedirectPath } from '@/features/auth/redirect';

/** Da dove si veniva quando il gate ha interrotto la navigazione. */
interface LoginSearch {
  redirect?: string;
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const target = search['redirect'];
    return typeof target === 'string' ? { redirect: target } : {};
  },
  beforeLoad: ({ context, search }) => {
    if (context.session.getSessionState() === 'authenticated') {
      // Chi è già dentro non vede il login. Il percorso di ritorno passa dal
      // filtro: arriva dall'URL, quindi non è affidabile per definizione.
      throw redirect({ href: safeRedirectPath(search.redirect) });
    }
  },
  component: LoginPlaceholder
});

function LoginPlaceholder() {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Accedi</h1>
      <p className="text-muted">
        TODO FE-M1b: il form di accesso. Le fondamenta di sessione (token,
        rinnovo, gate delle rotte) sono già in piedi da FE-M1a.
      </p>
    </section>
  );
}
