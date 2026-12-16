import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  NoticePrefs,
  newNoticeCount,
  nextSeenAt,
  noticeCategoriesArg,
  parseNoticePrefs,
  serializeNoticePrefs,
} from '../shared/notice-prefs';
import { AuthService } from './auth-service';
import { NoticeService } from './notice-service';

const PREFS_KEY = 'kac.notices.prefs';
/** Dřívější klíč sdílený celým prohlížečem — při prvním spuštění se smaže. */
const LEGACY_SEEN_KEY = 'kac.notices.seenAt';

/** Čas přečtení patří účtu, ne prohlížeči (mobilní protějšek: `NoticePrefs.claimOwner`). */
function seenKey(accountUid: string): string {
  return `kac.notices.seenAt.${accountUid}`;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Zakázané úložiště — není co mazat.
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Plné nebo zakázané úložiště — volba pak platí jen do zavření stránky.
  }
}

/**
 * Nastavení přehledu upozornění a odznak s počtem nových upozornění k vlastnímu zboží
 * (docs/upozorneni.md). Všechno žije jen na klientovi (localStorage): volba zemí a kategorií
 * i čas, kdy uživatel přehled naposledy viděl — ten zvlášť pro každý účet, jinak by po
 * přihlášení jiného účtu na stejném zařízení platil čas předchozího a jeho dosud neviděná
 * upozornění by se tvářila jako přečtená. Server dostane jen argumenty dotazu.
 *
 * Odznak počítá shody z `myNoticeMatches` novější než poslední zobrazení `/notices`
 * (`matchedAt` — i vazbu potvrzenou až po zveřejnění upozornění).
 * Web nemá push, takže se ptá při přihlášení, při návratu do záložky a po změně kategorií —
 * stejně jako odznak účtenek (`ReceiptService.refreshSummary`). Země se u vlastního zboží
 * nefiltrují (nález z jiné země se týká stejného EANu), kategorie ano.
 */
@Injectable({ providedIn: 'root' })
export class NoticeFeedService {
  private readonly auth = inject(AuthService);
  private readonly noticeService = inject(NoticeService);

  private readonly prefsSignal = signal<NoticePrefs>(parseNoticePrefs(readStorage(PREFS_KEY)));
  private readonly lastSeenSignal = signal<string | null>(null);
  /** Účet, jehož čas přečtení je v `lastSeenSignal` (`null` = nikdo přihlášený). */
  private seenOwner: string | null = null;
  private readonly newCountSignal = signal(0);

  readonly prefs = this.prefsSignal.asReadonly();
  /** Kdy uživatel naposledy viděl přehled vlastních upozornění — `null` = ještě nikdy. */
  readonly lastSeenAt = this.lastSeenSignal.asReadonly();
  /** Počet nových upozornění k vlastnímu zboží (odznak v menu a na úvodu hledání). */
  readonly newCount = this.newCountSignal.asReadonly();

  /**
   * Filtr kategorií pro `productNotices` i `myNoticeMatches`. Filtr zemí si skládá přehled sám
   * (`noticeCountriesArg` se zemí appky) — odznak země nepotřebuje a shell appky tak nenatahuje
   * `CountryService`.
   */
  readonly categoriesArg = computed(() => noticeCategoriesArg(this.prefsSignal()));

  private refreshSubscription: Subscription | null = null;

  constructor() {
    removeStorage(LEGACY_SEEN_KEY);
    effect(() => {
      const account = this.auth.accountUid();
      // Sleduje se i filtr kategorií — upozornění mimo vybrané kategorie se nepočítají.
      this.categoriesArg();
      untracked(() => {
        if (account !== this.seenOwner) {
          this.seenOwner = account;
          this.refreshSubscription?.unsubscribe();
          this.lastSeenSignal.set(account === null ? null : readStorage(seenKey(account)));
        }
        if (account !== null) {
          this.refreshNewCount();
        } else {
          this.refreshSubscription?.unsubscribe();
          this.newCountSignal.set(0);
        }
      });
    });
    if (typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') this.refreshNewCount();
      };
      document.addEventListener('visibilitychange', onVisible);
      inject(DestroyRef).onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisible);
        this.refreshSubscription?.unsubscribe();
      });
    }
  }

  setPrefs(prefs: NoticePrefs): void {
    this.prefsSignal.set(prefs);
    writeStorage(PREFS_KEY, serializeNoticePrefs(prefs));
  }

  /**
   * Uživatel právě viděl svá upozornění (přehled `/notices` je načetl) — odznak zmizí a čas
   * se posune. `matchedAts` jsou časy shod, které viděl (ochrana proti hodinám zařízení, které
   * se za serverem opožďují — `nextSeenAt`).
   */
  markSeen(matchedAts: readonly string[]): void {
    const owner = this.seenOwner;
    if (owner === null) return;
    const seen = nextSeenAt(this.lastSeenSignal(), new Date(), matchedAts);
    this.lastSeenSignal.set(seen);
    writeStorage(seenKey(owner), seen);
    this.newCountSignal.set(0);
  }

  /** Obnoví odznak; chyba (offline, odhlášení) se tiše přejde — odznak je jen nápověda. */
  refreshNewCount(): void {
    if (this.seenOwner === null) return;
    this.refreshSubscription?.unsubscribe();
    this.refreshSubscription = this.noticeService
      .newNoticeMatches(this.lastSeenSignal(), this.categoriesArg())
      .subscribe({
        // Počítá se proti času platnému při odpovědi — kdyby uživatel mezitím otevřel
        // přehled, nesmí odpověď na starší dotaz odznak vrátit.
        next: (matches) => this.newCountSignal.set(newNoticeCount(matches, this.lastSeenSignal())),
        error: () => {},
      });
  }
}
