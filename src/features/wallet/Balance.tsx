import { useSessionState } from '@/features/auth/queries';
import { useWallet } from '@/features/wallet/queries';

/**
 * Il saldo, in linea.
 *
 * Compare dove una decisione costa token — oggi solo la conferma di
 * un'iscrizione a pagamento — e **mai** a chi non ha una sessione: il saldo di
 * nessuno non è zero, è un dato che non esiste.
 *
 * Non è un componente di stato: se il saldo non è ancora arrivato non mostra
 * «0» né uno scheletro, mostra niente. Un numero sbagliato per un istante,
 * accanto a un bottone che muove denaro, è peggio di un numero assente.
 */
export function Balance() {
  const sessionState = useSessionState();
  const wallet = useWallet({ enabled: sessionState === 'authenticated' });

  if (wallet.data === undefined) return null;

  return (
    <span className="text-sm text-muted">
      Il tuo saldo: <strong className="text-fg">{wallet.data.balance}</strong>{' '}
      token
    </span>
  );
}
