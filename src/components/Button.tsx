import type { ComponentPropsWithoutRef } from 'react';

/**
 * Bottone dell'applicazione. Non è un design system: è il minimo che evita di
 * riscrivere le stesse classi in tre pagine e di far divergere l'altezza del
 * bersaglio tattile fra un submit e un «annulla».
 */

/** Stessa altezza minima di `FormField`: i controlli si allineano. */
const BASE =
  'inline-flex min-h-11 items-center justify-center rounded-md px-4 py-2 font-medium disabled:opacity-60';

const TONES = {
  primary: 'bg-brand text-brand-contrast',
  danger: 'bg-danger text-bg',
  ghost: 'border border-border bg-surface text-fg'
} as const;

export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  tone?: keyof typeof TONES;
}

export function Button({ tone = 'primary', type, ...props }: ButtonProps) {
  return (
    // `type` esplicito: in un form, un bottone senza `type` è un submit, e un
    // «annulla» che invia il form è un bug che si scopre tardi.
    <button
      {...props}
      type={type ?? 'button'}
      className={`${BASE} ${TONES[tone]}`}
    />
  );
}
