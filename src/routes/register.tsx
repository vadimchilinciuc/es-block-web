import { createFileRoute, redirect } from '@tanstack/react-router';

import { DEFAULT_REDIRECT_PATH } from '@/features/auth/redirect';

export const Route = createFileRoute('/register')({
  beforeLoad: ({ context }) => {
    if (context.session.getSessionState() === 'authenticated') {
      throw redirect({ href: DEFAULT_REDIRECT_PATH });
    }
  },
  component: RegisterPlaceholder
});

function RegisterPlaceholder() {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Crea un account</h1>
      <p className="text-muted">
        TODO FE-M1b: il form di registrazione (`username`, `email`, `password`).
        Il `201` non porta token: dopo la registrazione il client esegue il
        login da solo.
      </p>
    </section>
  );
}
