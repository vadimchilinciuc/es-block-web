import {
  Link,
  createFileRoute,
  redirect,
  useNavigate
} from '@tanstack/react-router';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/Button';
import { FormAlert } from '@/components/FormAlert';
import { FormField } from '@/components/FormField';
import { useLogin } from '@/features/auth/mutations';
import { safeRedirectPath } from '@/features/auth/redirect';
import { validateEmail, validateRequired } from '@/features/auth/validation';
import { formErrorMessage } from '@/lib/api/errors';

/** Da dove si veniva quando il gate ha interrotto la navigazione. */
interface LoginSearch {
  redirect?: string;
  /** Si arriva da una registrazione riuscita a cui è mancato solo l'accesso. */
  registered?: boolean;
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const target = search['redirect'];
    return {
      ...(typeof target === 'string' ? { redirect: target } : {}),
      ...(search['registered'] === true || search['registered'] === 'true'
        ? { registered: true }
        : {})
    };
  },
  beforeLoad: ({ context, search }) => {
    if (context.session.getSessionState() === 'authenticated') {
      // Chi è già dentro non vede il login. Il percorso di ritorno passa dal
      // filtro: arriva dall'URL, quindi non è affidabile per definizione.
      throw redirect({ href: safeRedirectPath(search.redirect) });
    }
  },
  component: LoginPage
});

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const login = useLogin();

  // Il contratto è chiaro: `POST /auth/login` chiede **email** e password.
  // Non esiste un accesso per nome utente, e non lo si simula qui.
  const [values, setValues] = useState({ email: '', password: '' });
  const [clientErrors, setClientErrors] = useState<{
    email?: string | undefined;
    password?: string | undefined;
  }>({});

  function validateField(field: 'email' | 'password', value: string) {
    return field === 'email'
      ? validateEmail(value)
      : validateRequired(value, 'Inserisci una password.');
  }

  function validateAll() {
    return {
      email: validateField('email', values.email),
      password: validateField('password', values.password)
    };
  }

  function handleChange(field: 'email' | 'password', value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    // Un errore già mostrato sparisce appena il valore torna valido.
    if (clientErrors[field] !== undefined) {
      setClientErrors((previous) => ({
        ...previous,
        [field]: validateField(field, value)
      }));
    }
  }

  function handleBlur(field: 'email' | 'password') {
    setClientErrors((previous) => ({
      ...previous,
      [field]: validateField(field, values[field])
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validateAll();
    setClientErrors(errors);
    if (errors.email !== undefined || errors.password !== undefined) return;

    login.mutate(values, {
      onSuccess: () => {
        void navigate({ href: safeRedirectPath(search.redirect) });
      }
    });
  }

  /**
   * Il messaggio d'errore del login sta **sempre** in testa al form, mai su un
   * campo. Il backend risponde `401` con un messaggio unico che non distingue
   * email inesistente da password sbagliata (`ADR-002` D4): appoggiarlo a un
   * campo ricostruirebbe lato client la distinzione che il backend nega, e
   * regalerebbe a chiunque un modo per sapere quali email sono registrate.
   */
  const headline =
    login.error !== null ? formErrorMessage(login.error) : undefined;

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Accedi</h1>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {search.registered === true && login.error === null && (
          <FormAlert tone="success">
            Account creato. Accedi con le tue credenziali.
          </FormAlert>
        )}

        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={values.email}
          onChange={(event) => handleChange('email', event.target.value)}
          onBlur={() => handleBlur('email')}
          error={clientErrors.email}
        />

        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={values.password}
          onChange={(event) => handleChange('password', event.target.value)}
          onBlur={() => handleBlur('password')}
          error={clientErrors.password}
        />

        <Button type="submit" disabled={login.isPending}>
          {login.isPending ? 'Accesso in corso…' : 'Accedi'}
        </Button>
      </form>

      <p className="text-sm text-muted">
        Non hai un account?{' '}
        <Link
          to="/register"
          search={
            search.redirect !== undefined ? { redirect: search.redirect } : {}
          }
          className="font-medium text-brand underline"
        >
          Crea un account
        </Link>
      </p>
    </section>
  );
}
