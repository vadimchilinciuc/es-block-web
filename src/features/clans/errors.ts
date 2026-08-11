import { cooldownUntilFrom, formErrorMessage } from '@/lib/api/errors';

/**
 * Il messaggio da mostrare quando un'azione di membership viene rifiutata.
 *
 * Un solo caso merita di essere riscritto lato client, ed è il **cooldown**: il
 * backend manda la data di sblocco nei `details` del `409` (`cooldownUntil`),
 * e quel dato è ciò che trasforma un rifiuto in un'informazione. «Rientro non
 * ancora possibile» dice che è andata male; «potrai entrare di nuovo dal 25
 * agosto 2026» dice **quando** riprovare, ed è una cosa diversa.
 *
 * Per tutto il resto vale la regola di sempre (`CLAUDE.md` §3): il `message` del
 * backend è già in italiano e non si riscrive qui. Una-squad-per-gioco, squad
 * già iscritta, leadership da trasferire prima di uscire — sono conflitti che il
 * backend sa spiegare meglio di quanto potremmo indovinare noi, e che cambiano
 * insieme alle sue regole.
 */
export function membershipErrorMessage(error: unknown): string {
  const until = cooldownUntilFrom(error);
  if (until !== null) {
    return `Potrai entrare di nuovo dal ${formatCooldownDate(until)}.`;
  }

  return formErrorMessage(error);
}

/**
 * La data del cooldown per esteso: «25 agosto 2026», non `2026-08-25T10:00:00Z`.
 *
 * Il giorno basta — il lock è di quattordici giorni, e l'ora esatta non cambia
 * nessuna decisione di chi legge. Mostrarla darebbe una precisione che
 * suggerirebbe di riprovare al minuto giusto.
 */
export function formatCooldownDate(date: Date): string {
  return date.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}
