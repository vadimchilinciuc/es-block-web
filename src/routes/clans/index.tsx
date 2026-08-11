import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { Pagination } from '@/components/Pagination';
import { useSessionState } from '@/features/auth/queries';
import { useClans } from '@/features/clans/queries';
import type { Clan } from '@/features/clans/queries';
import { formErrorMessage } from '@/lib/api/errors';
import { FIRST_PAGE, normalizePage, pageCount } from '@/lib/pagination';

/**
 * Elenco dei clan.
 *
 * **Pubblica**: `GET /clans` ha `security: []` nel contratto — i clan sono
 * vetrina, come i tornei, e servono per il go-to-market a link condivisibili
 * (`ADR-001`). Il file è uscito da `_auth/` quando il backend l'ha aperta, e
 * **l'URL non è cambiato**: `_auth` è un layout pathless, non un segmento.
 *
 * Il dettaglio di una **squad** resta invece protetto, ed è una scelta, non una
 * dimenticanza: lì ci sono `members` e `pending`, cioè persone.
 */

interface ClansSearch {
  page: number;
}

export const Route = createFileRoute('/clans/')({
  validateSearch: (search: Record<string, unknown>): ClansSearch => ({
    page: normalizePage(search['page'])
  }),
  component: ClansPage
});

function ClansPage() {
  const { page } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const clans = useClans(page);

  function goToPage(next: number) {
    void navigate({ search: { page: next } });
  }

  if (clans.isPending) {
    return (
      <Layout>
        <p className="text-muted">Caricamento dei clan…</p>
      </Layout>
    );
  }

  if (clans.isError) {
    return (
      <Layout>
        <FormAlert>{formErrorMessage(clans.error)}</FormAlert>
        <Button tone="ghost" onClick={() => void clans.refetch()}>
          Riprova
        </Button>
      </Layout>
    );
  }

  const { data, total, limit } = clans.data;
  const pages = pageCount(total, limit);

  return (
    <Layout>
      {data.length === 0 ? (
        <EmptyState
          page={page}
          pages={pages}
          onFirstPage={() => goToPage(FIRST_PAGE)}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {data.map((clan) => (
              <li key={clan.id}>
                <ClanRow clan={clan} />
              </li>
            ))}
          </ul>

          <Pagination
            page={page}
            pageCount={pages}
            onPageChange={goToPage}
            label="Paginazione dei clan"
          />
        </>
      )}
    </Layout>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Clan</h1>
        <CreateClanLink />
      </div>
      {children}
    </section>
  );
}

/**
 * Il comando compare solo a chi ha una sessione. Da anonimo l'elenco resta
 * pulito: portare al login qualcuno che non aveva chiesto di entrare è un
 * vicolo cieco travestito da invito, e la pagina esiste proprio perché la si
 * possa guardare senza account.
 */
function CreateClanLink() {
  const sessionState = useSessionState();
  if (sessionState !== 'authenticated') return null;

  return (
    <Link
      to="/clans/new"
      className="inline-flex min-h-11 items-center rounded-md bg-brand px-4 font-medium text-brand-contrast"
    >
      Crea un clan
    </Link>
  );
}

function ClanRow({ clan }: { clan: Clan }) {
  return (
    <Link
      to="/clans/$clanId"
      params={{ clanId: clan.id }}
      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
    >
      <span className="font-medium">{clan.name}</span>
      {clan.tag !== undefined && (
        <span className="text-sm text-muted">[{clan.tag}]</span>
      )}
    </Link>
  );
}

/**
 * Vuoto per due motivi diversi, e vanno detti in modo diverso: non esiste
 * ancora nessun clan, oppure si è finiti oltre l'ultima pagina scrivendo
 * l'indirizzo a mano. Nel secondo caso la via d'uscita è un link, non un
 * messaggio d'errore.
 */
function EmptyState({
  page,
  pages,
  onFirstPage
}: {
  page: number;
  pages: number;
  onFirstPage: () => void;
}) {
  if (page > pages) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface px-4 py-8">
        {/* Una frase sola, non tre nodi di testo cuciti attorno a un valore:
            spezzata, non è più leggibile né da un test né da un lettore di
            schermo, che la annuncerebbe a pezzi. */}
        <p className="text-muted">
          {`Questa pagina non esiste: l’elenco finisce alla pagina ${pages}.`}
        </p>
        <Button tone="ghost" onClick={onFirstPage}>
          Torna alla prima pagina
        </Button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-8">
      <p className="text-muted">
        Nessun clan ancora. Il primo che verrà creato comparirà qui.
      </p>
    </div>
  );
}
