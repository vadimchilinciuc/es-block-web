import type { ReactNode } from 'react';

/**
 * Etichetta breve per un attributo strutturale: il gioco di una squad, la sua
 * piattaforma. Non è decorazione — la piattaforma decide l'eligibilità ai
 * tornei (`ADR-006` D5 del backend), quindi si legge a colpo d'occhio.
 *
 * Il colore non porta informazione da solo: `tone` cambia l'accento, ma il
 * testo dice sempre di cosa si tratta. Chi non distingue i colori legge
 * comunque «PC» e «valorant».
 */

const TONES = {
  neutral: 'border-border bg-surface-raised text-fg',
  brand: 'border-brand/40 bg-brand/10 text-brand'
} as const;

export interface BadgeProps {
  tone?: keyof typeof TONES;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
