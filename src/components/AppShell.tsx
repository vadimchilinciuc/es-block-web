import type { ReactNode } from 'react';

/**
 * Contenitore comune a tutte le pagine.
 *
 * Mobile-first: la colonna centrale è pensata per il telefono e si allarga sui
 * viewport grandi. La navigazione (bottom bar su mobile, sidebar su desktop)
 * nasce con FE-M1, quando ci saranno più di una pagina da collegare.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-bg text-fg">
      <main className="flex-1">{children}</main>
    </div>
  );
}
