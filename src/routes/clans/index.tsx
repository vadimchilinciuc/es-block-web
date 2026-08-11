import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { Pagination } from '@/components/Pagination';
import { useSessionState } from '@/features/auth/queries';
import { FIRST_PAGE, pageCount, useClans } from '@/features/clans/queries';
import type { Clan } from '@/features/clans/queries';
import { formErrorMessage } from '@/lib/api/errors';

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

/**
 * La pagina sta nell'URL, non in uno stato locale: un elenco paginato è
 * linkabile, e `/clans?page=3` deve sopravvivere al ricaricamento.
 *
 * Qui si **normalizza**, non si valida soltanto. Il contratto risponde `400` a
 * `page` fuori intervallo invece di correggerlo in silenzio
 * (`API_CONVENTIONS.md` §2), quindi un URL scritto a mano — `?page=0`,
 * `?page=abc`, `?page=-3` — arriverebbe al backend così com'è e tornerebbe
 * come errore a schermo. Un indirizzo storpiato non è un errore dell'utente
 * da mostrare: è un valore da riportare al primo valore sensato.
 */
function normalizePage(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return FIRST_PAGE;
  return Math.max(FIRST_PAGE, Math.floor(value));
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
