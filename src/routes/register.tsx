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
import { useRegister } from '@/features/auth/mutations';
import { safeRedirectPath } from '@/features/auth/redirect';
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MIN_LENGTH,
  validateEmail,
  validatePassword,
  validateUsername
} from '@/features/auth/validation';
import { fieldErrorFrom, formErrorMessage } from '@/lib/api/errors';

/** Dove si stava andando quando il gate ha interrotto la navigazione. */
interface RegisterSearch {
  redirect?: string;
}

export const Route = createFileRoute('/register')({
  validateSearch: (search: Record<string, unknown>): RegisterSearch => {
    const target = search['redirect'];
    return typeof target === 'string' ? { redirect: target } : {};
  },
  beforeLoad: ({ context, search }) => {
    if (context.session.getSessionState() === 'authenticated') {
      throw redirect({ href: safeRedirectPath(search.redirect) });
    }
  },
  component: RegisterPage
});

/** I campi del form, e i puntatori JSON con cui il backend li nomina. */
const FIELD_PATHS = {
  username: '/username',
  email: '/email',
  password: '/password'
} as const;

type FieldName = keyof typeof FIELD_PATHS;
type FieldErrors = { [K in FieldName]?: string | undefined };

function RegisterPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const register = useRegister();

  const [values, setValues] = useState({
    username: '',
    email: '',
    password: ''
  });
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  function validateField(field: FieldName, value: string): string | undefined {
    if (field === 'username') return validateUsername(value);
    if (field === 'email') return validateEmail(value);
    return validatePassword(value);
  }

  function validateAll(): FieldErrors {
    const errors: FieldErrors = {};
    for (const field of Object.keys(FIELD_PATHS) as FieldName[]) {
      const message = validateField(field, values[field]);
      if (message !== undefined) errors[field] = message;
    }
    return errors;
  }

  function handleChange(field: FieldName, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    // Un errore già mostrato sparisce appena il valore torna valido: lasciarlo
    // finché non si riprova fa credere che la correzione non sia servita.
    if (clientErrors[field] !== undefined) {
      setClientErrors((previous) => ({
        ...previous,
        [field]: validateField(field, value)
      }));
    }
  }

  function handleBlur(field: FieldName) {
    setClientErrors((previous) => ({
      ...previous,
      [field]: validateField(field, values[field])
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validateAll();
    setClientErrors(errors);
    if (Object.keys(errors).length > 0) return;

    register.mutate(values, {
      onSuccess: (outcome) => {
        if (outcome.kind === 'authenticated') {
          void navigate({ href: safeRedirectPath(search.redirect) });
          return;
        }

        // L'account **esiste**: non si torna al form di registrazione, dove un
        // secondo tentativo incasserebbe un 409 sul proprio stesso account.
        void navigate({
          to: '/login',
          search: {
            ...(search.redirect !== undefined
              ? { redirect: search.redirect }
              : {}),
            registered: true
          }
        });
      }
    });
  }

  // Un errore del backend che nomina un campo va sul campo; se non ne nomina
  // nessuno — è il caso del 409 su email o username già presi — va in testa.
  const apiFieldErrors: FieldErrors = {};
  for (const [field, path] of Object.entries(FIELD_PATHS) as [
    FieldName,
    string
  ][]) {
    const message = fieldErrorFrom(register.error, path);
    if (message !== undefined) apiFieldErrors[field] = message;
  }

  const headline =
    register.error !== null && Object.keys(apiFieldErrors).length === 0
      ? formErrorMessage(register.error)
      : undefined;

  function errorFor(field: FieldName): string | undefined {
    return clientErrors[field] ?? apiFieldErrors[field];
  }

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Crea un account</h1>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {headline !== undefined && <FormAlert>{headline}</FormAlert>}

        <FormField
          label="Nome utente"
          name="username"
          autoComplete="username"
          required
          value={values.username}
          onChange={(event) => handleChange('username', event.target.value)}
          onBlur={() => handleBlur('username')}
          error={errorFor('username')}
          hint={`Almeno ${USERNAME_MIN_LENGTH} caratteri.`}
        />

        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={values.email}
          onChange={(event) => handleChange('email', event.target.value)}
          onBlur={() => handleBlur('email')}
          error={errorFor('email')}
        />

        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={values.password}
          onChange={(event) => handleChange('password', event.target.value)}
          onBlur={() => handleBlur('password')}
          error={errorFor('password')}
          hint={`Almeno ${PASSWORD_MIN_LENGTH} caratteri.`}
        />

        <Button type="submit" disabled={register.isPending}>
          {register.isPending ? 'Creazione in corso…' : 'Crea account'}
        </Button>
      </form>

      <p className="text-sm text-muted">
        Hai già un account?{' '}
        <Link
          to="/login"
          search={
            search.redirect !== undefined ? { redirect: search.redirect } : {}
          }
          className="font-medium text-brand underline"
        >
          Accedi
        </Link>
      </p>
    </section>
  );
}
