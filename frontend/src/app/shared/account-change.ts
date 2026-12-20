import { effect, inject, untracked } from '@angular/core';
import { AuthService } from '../services/auth-service';

/**
 * Zavolá `onChange`, když se za života komponenty změní přihlášený účet — odhlášení, zánik
 * session, nebo jiný účet přihlášený v jiné záložce, který si tahle záložka převezme při obnově
 * tokenu (refresh cookie je společná). Počáteční účet se nehlásí a obnova tokenu téhož účtu
 * `accountUid` nemění, takže se kvůli ní nic nespouští.
 *
 * Pro stránky se soukromými daty (zpětná vazba, administrace): route guard ověřuje jen při
 * navigaci, otevřená stránka by jinak dál ukazovala data předchozího účtu. Volat v injekčním
 * kontextu (konstruktor komponenty).
 */
export function onAccountChange(onChange: (account: string | null) => void): void {
  const auth = inject(AuthService);
  let previous = untracked(() => auth.accountUid());
  effect(() => {
    const account = auth.accountUid();
    if (account === previous) return;
    previous = account;
    untracked(() => onChange(account));
  });
}
