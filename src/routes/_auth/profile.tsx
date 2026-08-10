import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { useLogout } from '@/features/auth/mutations';
import { DEFAULT_REDIRECT_PATH } from '@/features/auth/redirect';
import {
  useDeleteProfile,
  useProfile,
  useUpdateProfile
} from '@/features/profile/queries';
import type { ProfileUpdate, UserProfile } from '@/features/profile/queries';
import { ApiError, fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';

/**
 * Protetta per collocazione: sta sotto `_auth/`, quindi il gate del layout ha
 * già verificato la sessione prima che questo componente esista. Nessun
 * controllo da ripetere qui.
 */
export const Route = createFileRoute('/_auth/profile')({
  component: ProfilePage
});

/** Le piattaforme le enumera il contratto: non se ne aggiungono qui. */
const PLATFORMS = ['PC', 'Xbox', 'PlayStation'] as const;
type Platform = (typeof PLATFORMS)[number];

/** Le reti sociali previste dal contratto, con l'etichetta da mostrare. */
const SOCIAL_FIELDS = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'twitter', label: 'X / Twitter' },
  { key: 'youtube', label: 'YouTube' }
] as const;

type SocialKey = (typeof SOCIAL_FIELDS)[number]['key'];

interface ProfileForm {
  username: string;
  email: string;
  avatar: string;
  platforms: Platform[];
  social: Record<SocialKey, string>;
}

function toForm(profile: UserProfile): ProfileForm {
  return {
    username: profile.username,
    email: profile.email,
    avatar: profile.avatar ?? '',
    platforms: profile.platforms ?? [],
    social: {
      facebook: profile.social?.facebook ?? '',
      instagram: profile.social?.instagram ?? '',
      twitter: profile.social?.twitter ?? '',
      youtube: profile.social?.youtube ?? ''
    }
  };
}

function ProfilePage() {
  const profile = useProfile();

  if (profile.isPending) {
    return (
      <Layout>
        <p className="text-muted">Caricamento del profilo…</p>
      </Layout>
    );
  }

  if (profile.isError) {
    return (
      <Layout>
        <FormAlert>{formErrorMessage(profile.error)}</FormAlert>
        <Button tone="ghost" onClick={() => void profile.refetch()}>
          Riprova
        </Button>
      </Layout>
    );
  }

  // La chiave rimonta il form quando il profilo cambia identità: uno stato di
  // modifica ereditato da un altro utente sarebbe un dato di qualcun altro.
  return <ProfileEditor key={profile.data.id} profile={profile.data} />;
}

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Profilo</h1>
      {children}
    </section>
  );
}

function ProfileEditor({ profile }: { profile: UserProfile }) {
  const navigate = useNavigate();
  const logout = useLogout();
  const update = useUpdateProfile();
  const remove = useDeleteProfile();

  const [form, setForm] = useState<ProfileForm>(() => toForm(profile));
  const [saved, setSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Il profilo può cambiare sotto i piedi del form (un refetch, o il `200` di
  // un salvataggio): i campi seguono la cache, che è la sola verità.
  useEffect(() => {
    setForm(toForm(profile));
  }, [profile]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);

    // Si mandano solo i campi che hanno un valore: il contratto vuole
    // `avatar` non vuoto e `platforms` con almeno un elemento, quindi una
    // stringa vuota mandata «per completezza» tornerebbe indietro come 400.
    const body: ProfileUpdate = {
      username: form.username.trim(),
      email: form.email.trim(),
      ...(form.avatar.trim().length > 0 ? { avatar: form.avatar.trim() } : {}),
      ...(form.platforms.length > 0 ? { platforms: form.platforms } : {}),
      // `null` è come il contratto cancella un social: una stringa vuota non
      // è un URI valido e verrebbe rifiutata.
      social: Object.fromEntries(
        SOCIAL_FIELDS.map(({ key }) => [
          key,
          form.social[key].trim().length > 0 ? form.social[key].trim() : null
        ])
      )
    };

    update.mutate(body, { onSuccess: () => setSaved(true) });
  }

  function handleDelete() {
    remove.mutate(undefined, {
      onSuccess: () => {
        // L'account non c'è più: la sessione si chiude e la cache si svuota
        // prima di lasciare la pagina, altrimenti il profilo appena cancellato
        // resterebbe in memoria fino al ricaricamento.
        logout();
        void navigate({ href: DEFAULT_REDIRECT_PATH });
      }
    });
  }

  function togglePlatform(platform: Platform) {
    setForm((previous) => ({
      ...previous,
      platforms: previous.platforms.includes(platform)
        ? previous.platforms.filter((value) => value !== platform)
        : [...previous.platforms, platform]
    }));
  }

  /**
   * Il `409` del `PUT` è un conflitto su un dato altrui — email o nome utente
   * già presi — e il backend non lo accompagna con `details`. Si mostra sul
   * campo email, che è il caso documentato (`features/profile/README.md`),
   * invece che in testa: è lì che l'utente deve intervenire.
   */
  const conflictOnEmail =
    update.error !== null &&
    fieldErrorFrom(update.error, '/email') === undefined &&
    isConflict(update.error)
      ? formErrorMessage(update.error)
      : undefined;

  const headline =
    update.error !== null &&
    conflictOnEmail === undefined &&
    !hasFieldDetail(update.error)
      ? formErrorMessage(update.error)
      : undefined;

  return (
    <Layout>
      <p className="text-sm text-muted">
        Ruoli:{' '}
        {/* Un utente può averne più di uno (`ADR-002` E1 del backend). */}
        {profile.roles.join(', ')}
      </p>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}
        {saved && update.error === null && (
          <FormAlert tone="success">Profilo aggiornato.</FormAlert>
        )}

        <FormField
          label="Nome utente"
          name="username"
          autoComplete="username"
          value={form.username}
          onChange={(event) =>
            setForm((previous) => ({
              ...previous,
              username: event.target.value
            }))
          }
          error={fieldErrorFrom(update.error, '/username')}
        />

        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(event) =>
            setForm((previous) => ({ ...previous, email: event.target.value }))
          }
          error={fieldErrorFrom(update.error, '/email') ?? conflictOnEmail}
        />

        <FormField
          label="Avatar"
          name="avatar"
          type="url"
          value={form.avatar}
          onChange={(event) =>
            setForm((previous) => ({ ...previous, avatar: event.target.value }))
          }
          error={fieldErrorFrom(update.error, '/avatar')}
          hint="URL di un'immagine. Non impostato se lasciato vuoto."
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-fg">Piattaforme</legend>
          {PLATFORMS.map((platform) => (
            <label
              key={platform}
              className="flex min-h-11 items-center gap-2 text-fg"
            >
              <input
                type="checkbox"
                name="platforms"
                checked={form.platforms.includes(platform)}
                onChange={() => togglePlatform(platform)}
                className="size-4 accent-brand"
              />
              {platform}
            </label>
          ))}
        </fieldset>

        {SOCIAL_FIELDS.map(({ key, label }) => (
          <FormField
            key={key}
            label={label}
            name={key}
            type="url"
            value={form.social[key]}
            onChange={(event) =>
              setForm((previous) => ({
                ...previous,
                social: { ...previous.social, [key]: event.target.value }
              }))
            }
            error={fieldErrorFrom(update.error, `/social/${key}`)}
          />
        ))}

        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Salvataggio…' : 'Salva'}
        </Button>
      </form>

      <Button tone="ghost" onClick={logoutAndLeave}>
        Esci
      </Button>

      {/* Zona pericolosa, staccata dal resto: la cancellazione non deve
          trovarsi accanto al salvataggio. */}
      <div className="flex flex-col gap-3 rounded-md border border-danger/40 p-4">
        <h2 className="text-lg font-semibold">Elimina account</h2>
        <p className="text-sm text-muted">
          L&apos;operazione è irreversibile: profilo, iscrizioni e storico non
          si recuperano.
        </p>

        {remove.error !== null && (
          <FormAlert>{formErrorMessage(remove.error)}</FormAlert>
        )}

        {confirmingDelete ? (
          // Conferma a due passi, in pagina: un `window.confirm` non è
          // stilabile, non è raggiungibile allo stesso modo da tastiera su
          // tutti i browser, e in una PWA installata sembra un errore di
          // sistema più che una domanda dell'app.
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-fg">
              Confermi l&apos;eliminazione definitiva dell&apos;account?
            </p>
            <div className="flex gap-2">
              <Button
                tone="danger"
                onClick={handleDelete}
                disabled={remove.isPending}
              >
                {remove.isPending ? 'Eliminazione…' : 'Sì, elimina'}
              </Button>
              <Button tone="ghost" onClick={() => setConfirmingDelete(false)}>
                Annulla
              </Button>
            </div>
          </div>
        ) : (
          <Button tone="danger" onClick={() => setConfirmingDelete(true)}>
            Elimina account
          </Button>
        )}
      </div>
    </Layout>
  );

  function logoutAndLeave() {
    logout();
    void navigate({ href: DEFAULT_REDIRECT_PATH });
  }
}

/** Lo status del conflitto su un valore unico: email o nome utente già presi. */
const CONFLICT = 409;

function isConflict(error: unknown): boolean {
  return error instanceof ApiError && error.statusCode === CONFLICT;
}

/** Vero se il backend ha nominato almeno un campo del form. */
function hasFieldDetail(error: unknown): boolean {
  const paths = [
    '/username',
    '/email',
    '/avatar',
    '/platforms',
    ...SOCIAL_FIELDS.map(({ key }) => `/social/${key}`)
  ];
  return paths.some((path) => fieldErrorFrom(error, path) !== undefined);
}
