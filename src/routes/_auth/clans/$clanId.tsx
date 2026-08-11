import { Link, createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FIRST_PAGE, useClan } from '@/features/clans/queries';
import { ApiError, formErrorMessage } from '@/lib/api/errors';

/**
 * Dettaglio di un clan.
 *
 * **Non elenca le sue squad**, e non è una dimenticanza: il contratto non offre
 * nessun modo di ottenerle — `GET /clans/{clanId}/squads` non esiste (il
 * percorso ha solo la `POST`), `Clan` non le contiene, e l'unica lettura di una
 * squad è per id singolo. Qui non c'è nemmeno un riquadro che se ne scusa: una
 * funzionalità assente non è uno stato vuoto. La lacuna è registrata in
 * `src/features/clans/README.md` e nel tracker, aperta verso il backend.
 */
export const Route = createFileRoute('/_auth/clans/$clanId')({
  component: ClanDetailPage
});

/**
 * Un id malformato è un `400`, uno che non esiste un `404`: il backend li
 * distingue di proposito, e la pagina non deve appiattirli su un messaggio solo
 * — «non trovato» e «indirizzo sbagliato» si risolvono in modi diversi.
 */
const NOT_FOUND = 404;
const BAD_REQUEST = 400;

function ClanDetailPage() {
  const { clanId } = Route.useParams();
  const clan = useClan(clanId);

  if (clan.isPending) {
    return (
      <Layout title="Clan">
        <p className="text-muted">Caricamento del clan…</p>
      </Layout>
    );
  }

  if (clan.isError) {
    const status =
      clan.error instanceof ApiError ? clan.error.statusCode : undefined;

    return (
      <Layout title="Clan">
        <FormAlert>{errorMessageFor(status, clan.error)}</FormAlert>

        {/* Riprovare ha senso solo se non è stato il backend a dire di no:
            un 404 non cambia esito perché lo si richiede una seconda volta. */}
        {status === undefined && (
          <Button tone="ghost" onClick={() => void clan.refetch()}>
            Riprova
          </Button>
        )}

        <BackToList />
      </Layout>
    );
  }

  return (
    <Layout title={clan.data.name}>
      <dl className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
        <Row label="Nome" value={clan.data.name} />
        {clan.data.tag !== undefined && (
          <Row label="Sigla" value={clan.data.tag} />
        )}
        {/* `ownerId` è un id di profilo: il contratto non offre modo di
            risolverlo in un nome — `/profile` è il profilo di chi ha il token,
            e non esiste una lettura per id. Si mostra ciò che si ha. */}
        <Row label="Proprietario" value={clan.data.ownerId} />
      </dl>

      <BackToList />
    </Layout>
  );
}

function errorMessageFor(status: number | undefined, error: unknown): string {
  if (status === NOT_FOUND) return 'Questo clan non esiste, o è stato sciolto.';
  if (status === BAD_REQUEST) return 'L’indirizzo di questo clan non è valido.';
  return formErrorMessage(error);
}

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}

/**
 * `search` è obbligatorio perché l'elenco dichiara `page` nella sua rotta: si
 * torna alla **prima** pagina, non a quella da cui si era partiti. Il router
 * non la ricorda, e inventare qui un ritorno «alla pagina giusta» vorrebbe dire
 * portarsi dietro uno stato che nessuno ha chiesto.
 */
function BackToList() {
  return (
    <Link
      to="/clans"
      search={{ page: FIRST_PAGE }}
      className="text-sm text-brand underline"
    >
      Torna all&apos;elenco dei clan
    </Link>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
