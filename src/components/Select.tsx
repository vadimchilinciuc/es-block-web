import { useId } from 'react';

/**
 * Scelta fra valori che il contratto enumera: il gioco di una squad, la sua
 * piattaforma, il membro a cui passare la leadership.
 *
 * Gemello di `FormField`, e per le stesse ragioni: `label` legata via `id`,
 * errore annunciato con `aria-describedby` e `aria-invalid`, bersaglio tattile
 * da 44px. Chi lo usa non può dimenticarsi l'accessibilità perché non ha modo
 * di passarla a mano.
 *
 * Un `select` nativo e non una tendina disegnata: su telefono apre il selettore
 * di sistema, che è già accessibile, già tradotto e già familiare.
 */

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string> {
  label: string;
  name: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  error?: string | undefined;
  hint?: string;
  disabled?: boolean;
}

export function Select<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
  error,
  hint,
  disabled
}: SelectProps<T>) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>

      <select
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        // Il valore che esce è uno di `options`, non una stringa qualsiasi:
        // l'asserzione vale perché il `select` non può produrre altro.
        onChange={(event) => onChange(event.target.value as T)}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy}
        className={`min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-fg ${
          error !== undefined ? 'border-danger' : 'border-border'
        }`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      {hint !== undefined && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}

      {error !== undefined && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
