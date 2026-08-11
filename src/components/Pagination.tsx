import { Button } from '@/components/Button';

/**
 * Navigazione fra le pagine di un elenco: precedente, indicatore, successiva.
 *
 * Mobile-first: i due bersagli tattili ereditano il `min-h-11` di `Button`, e
 * stanno agli estremi con l'indicatore in mezzo, dove il pollice non lo copre.
 *
 * Ai bordi i bottoni si **disabilitano**, non spariscono: un controllo che si
 * smaterializza sposta gli altri sotto il dito che stava per premerli.
 */
export interface PaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Nome del gruppo, per chi naviga a voce o da lettore di schermo. */
  label?: string;
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  label = 'Paginazione'
}: PaginationProps) {
  const isFirst = page <= 1;
  const isLast = page >= pageCount;

  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3">
      <Button
        tone="ghost"
        onClick={() => onPageChange(page - 1)}
        disabled={isFirst}
      >
        Precedente
      </Button>

      {/* `aria-live`: il cambio di pagina non sposta il focus, quindi senza
          questo un lettore di schermo non annuncerebbe che si è mossa. */}
      <p aria-live="polite" className="text-sm text-muted">
        Pagina {page} di {pageCount}
      </p>

      <Button
        tone="ghost"
        onClick={() => onPageChange(page + 1)}
        disabled={isLast}
      >
        Successiva
      </Button>
    </nav>
  );
}
