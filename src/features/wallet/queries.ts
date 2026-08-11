import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

/**
 * Il portafoglio — **il minimo indispensabile**, nato in FE-M3b.
 *
 * Non c'è una pagina wallet: è FE-M4. Qui serve solo il saldo, e serve in un
 * punto preciso — la conferma di un'iscrizione a pagamento, dove il prezzo da
 * solo non basta a decidere. La feature nasce già come cartella sua invece che
 * dentro `tournaments` perché il portafoglio non è dei tornei: è della persona.
 */

const WALLET_PATH = '/api/public/v1/wallet';

export type Wallet = components['schemas']['Wallet'];
export type LedgerTransaction = components['schemas']['LedgerTransaction'];

/**
 * `GET /wallet` è **una sola risorsa** che porta il saldo e una **pagina** di
 * movimenti: non ci sono due rotte da distinguere, quindi non c'è una chiave
 * `balance` separata da una `transactions`. La chiave è `detail(page, limit)`,
 * e `all` invalida il portafoglio intero — che è ciò che serve dopo un
 * movimento, perché cambiano insieme saldo e ultima pagina.
 */
export const walletKeys = {
  all: ['wallet'] as const,
  detail: (page: number, limit: number) =>
    ['wallet', 'detail', { page, limit }] as const
};

export const WALLET_PAGE_SIZE = 20;
const FIRST_PAGE = 1;

/**
 * Saldo e movimenti. `enabled` perché il saldo si chiede solo a chi ha una
 * sessione: `GET /wallet` senza token è un `401`, e a chi non è entrato il
 * saldo non si mostra affatto.
 */
export function useWallet(
  options: { enabled?: boolean; page?: number; limit?: number } = {}
) {
  const page = options.page ?? FIRST_PAGE;
  const limit = options.limit ?? WALLET_PAGE_SIZE;

  return useQuery({
    queryKey: walletKeys.detail(page, limit),
    queryFn: () =>
      unwrap(api.GET(WALLET_PATH, { params: { query: { page, limit } } })),
    enabled: options.enabled ?? true
  });
}
