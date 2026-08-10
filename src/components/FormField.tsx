import { useId } from 'react';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

/**
 * Il campo di form dell'applicazione: etichetta, controllo, area d'errore.
 *
 * È l'unico componente di forma disegnato per esteso — login, registrazione e
 * profilo sono composizione di questo. L'accessibilità è **strutturale**, non
 * una prop opzionale: l'`id` lega `label` e `input`, l'errore è annunciato via
 * `aria-describedby` e `aria-invalid`, e chi usa il componente non può
 * dimenticarsene perché non ha modo di passarli a mano.
 *
 * La provenienza dell'errore non cambia nulla qui: che arrivi dalla validazione
 * client o da `ApiError.detailFor()` (`src/lib/api/errors.ts`), la resa è la
 * stessa. Un errore del server che sembra diverso da uno locale insegna
 * all'utente una distinzione che non gli serve.
 */

/** Altezza minima del controllo: bersaglio tattile su telefono (44px). */
const TOUCH_TARGET = 'min-h-11';

type NativeInputProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'id' | 'aria-invalid' | 'aria-describedby' | 'className'
>;

export interface FormFieldProps extends NativeInputProps {
  label: string;
  /** Messaggio d'errore del campo. `undefined` = campo valido. */
  error?: string | undefined;
  /** Spiegazione sempre visibile (es. «almeno 8 caratteri»). */
  hint?: ReactNode;
}

export function FormField({
  label,
  error,
  hint,
  required,
  ...inputProps
}: FormFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  // L'ordine conta: il lettore di schermo annuncia prima cosa c'è che non va,
  // poi la regola da rispettare.
  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    // Colonna singola: mobile-first, e su desktop un form a una colonna resta
    // il più veloce da compilare.
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
        {required === true && (
          <span aria-hidden="true" className="ml-0.5 text-muted">
            *
          </span>
        )}
      </label>

      <input
        {...inputProps}
        id={id}
        required={required}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-md border bg-surface px-3 py-2 text-fg placeholder:text-muted ${TOUCH_TARGET} ${
          error !== undefined ? 'border-danger' : 'border-border'
        }`}
      />

      {hint !== undefined && hint !== null && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}

      {/* Sotto il campo, dove l'occhio arriva dopo aver letto il valore
          sbagliato. `role="alert"` perché l'errore compare dopo il submit o il
          blur: senza, chi non vede lo schermo non saprebbe che è successo. */}
      {error !== undefined && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
