import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { useCreateClan } from '@/features/clans/mutations';
import { FIRST_PAGE } from '@/features/clans/queries';
import { fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';

/**
 * Creazione di un clan.
 *
 * **Sta sotto `_auth/` mentre `/clans` è pubblica**, e le due cose convivono:
 * `_auth` è un layout pathless, quindi non aggiunge segmenti, e il router
 * risolve `/clans/new` con questo file perché un segmento **statico** ha la
 * precedenza su uno parametrico — `/clans/$clanId` non se lo prende. Guardare
 * i clan non richiede una sessione, crearne uno sì, e l'URL non tradisce la
 * differenza.
 */
export const Route = createFileRoute('/_auth/clans/new')({
  component: NewClanPage
});

/** I limiti li dichiara il contratto: `name` 3–40, `tag` 1–8. */
const NAME_MIN = 3;
const NAME_MAX = 40;
const TAG_MAX = 8;

function NewClanPage() {
  const navigate = useNavigate();
  const create = useCreateClan();

  const [name, setName] = useState('');
  const [tag, setTag] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // `tag` è opzionale nel contratto: una stringa vuota non è «nessuna sigla»,
    // è una sigla di zero caratteri, e tornerebbe indietro come 400.
    const trimmedTag = tag.trim();
    create.mutate(
      {
        name: name.trim(),
        ...(trimmedTag.length > 0 ? { tag: trimmedTag } : {})
      },
      {
        onSuccess: (clan) => {
          void navigate({
            to: '/clans/$clanId',
            params: { clanId: clan.id }
          });
        }
      }
    );
  }

  // In testa solo ciò che non ha trovato un campo: un 409 sul nome già preso
  // non porta `details`, e senza questo non si vedrebbe da nessuna parte.
  const headline =
    create.error !== null && !hasFieldDetail(create.error)
      ? formErrorMessage(create.error)
      : undefined;

  return (
    <Layout>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Nome"
          name="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrorFrom(create.error, '/name')}
          hint={`Da ${NAME_MIN} a ${NAME_MAX} caratteri.`}
        />

        <FormField
          label="Sigla"
          name="tag"
          value={tag}
          onChange={(event) => setTag(event.target.value)}
          error={fieldErrorFrom(create.error, '/tag')}
          hint={`Facoltativa, fino a ${TAG_MAX} caratteri. Compare accanto al nome.`}
        />

        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creazione…' : 'Crea il clan'}
        </Button>
      </form>

      <Link
        to="/clans"
        search={{ page: FIRST_PAGE }}
        className="text-sm text-brand underline"
      >
        Torna all&apos;elenco dei clan
      </Link>
    </Layout>
  );
}

/** Vero se il backend ha nominato un campo di questo form. */
function hasFieldDetail(error: unknown): boolean {
  return ['/name', '/tag'].some(
    (path) => fieldErrorFrom(error, path) !== undefined
  );
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Crea un clan</h1>
      <p className="text-sm text-muted">
        Ne diventi il proprietario: potrai creare le sue squad.
      </p>
      {children}
    </section>
  );
}
