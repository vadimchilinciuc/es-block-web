import {
  Outlet,
  createFileRoute,
  redirect,
  useRouter
} from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';

/**
 * Layout pathless: non aggiunge segmenti all'URL, esiste per il `beforeLoad`.
 * È **il** gate — tutto ciò che sta sotto `_auth/` è protetto per il fatto di
 * starci dentro, non perché ogni pagina si ricordi di controllare.
 */
export const Route = createFileRoute('/_auth')({
  beforeLoad: async ({ context, location }) => {
    const state = await context.session.ensureSession();

    if (state !== 'authenticated') {
      // `location.href` è il percorso interno che si stava tentando: si porta
      // al login perché dopo l'accesso si torni dove si stava, non su `/`.
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
  },
  errorComponent: SessionUnavailable,
  component: AuthLayout
});

function AuthLayout() {
  return <Outlet />;
}

/**
 * Il `beforeLoad` arriva qui solo per un errore di rete: un `401` non è
 * un'eccezione, è una risposta, e ha già portato al login.
 *
 * Quindi qui **non** si cancella nulla (`ADR-003`: un errore di rete non
 * invalida un token) e si offre di riprovare: `invalidate()` rigioca il
 * `beforeLoad`, che con la rete tornata trova la sessione ancora buona.
 */
function SessionUnavailable({ error }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10">
      <h1 className="text-xl font-semibold">Sessione non verificabile</h1>
      <p className="text-muted">
        Non è stato possibile contattare il server per verificare la sessione.
        L&apos;accesso non è scaduto: è la connessione a non aver risposto.
      </p>
      <p className="text-sm text-muted">{error.message}</p>
      <button
        type="button"
        onClick={() => void router.invalidate()}
        className="self-start rounded-md bg-brand px-4 py-2 font-medium text-brand-contrast"
      >
        Riprova
      </button>
    </section>
  );
}
