import { useQuery } from '@tanstack/react-query';

import { ensureSession } from '@/features/auth/session';
import type { SessionState } from '@/features/auth/session';
import { useProfile } from '@/features/profile/queries';

/**
 * «C'è una sessione?», domanda posta **fuori dal gate**.
 *
 * Dentro `_auth/` non serve: il `beforeLoad` ha già risolto tutto prima che il
 * componente esista. Su una rotta pubblica invece nessuno l'ha ancora chiesto,
 * e `getSessionState()` risponderebbe `'unknown'` a un utente perfettamente
 * autenticato arrivato da un link condiviso — che è esattamente il caso per cui
 * quelle rotte sono pubbliche. Senza questo, il proprietario di un clan non
 * vedrebbe i propri comandi sulla pagina del proprio clan.
 *
 * `ensureSession()` è idempotente ed economica: senza refresh token risponde
 * `'unauthenticated'` senza toccare la rete, e con un access token già in
 * memoria risponde subito.
 */
export const SESSION_QUERY_KEY = ['session'] as const;

export function useSessionState(): SessionState {
  const query = useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: () => ensureSession(),
    // La sessione non «scade» per il passare del tempo: cambia per un login,
    // un logout o un 401, e in tutti e tre i casi la cache viene svuotata o
    // riscritta da chi ha compiuto l'azione.
    staleTime: Infinity,
    retry: false
  });

  // Un errore di rete lascia la domanda **senza risposta**, non con un «no»:
  // è la distinzione che `ADR-003` fa fra `'unknown'` e `'unauthenticated'`, e
  // appiattirla nasconderebbe i comandi a chi ha solo perso il segnale.
  return query.data ?? 'unknown';
}

/**
 * Chi sto guardando la pagina, quando lo so.
 *
 * `undefined` copre tre casi che alla UI interessano allo stesso modo — non
 * autenticato, non ancora saputo, profilo non ancora arrivato — perché tutti e
 * tre portano alla stessa conclusione: **non mostrare comandi**. Mostrarli e
 * poi ritirarli sarebbe peggio che non mostrarli affatto.
 */
export function useCurrentUserId(): string | undefined {
  const state = useSessionState();
  const profile = useProfile({ enabled: state === 'authenticated' });
  return profile.data?.id;
}
