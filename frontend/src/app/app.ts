import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subscription, filter, map } from 'rxjs';
import { Viewer } from './models/auth';
import { AdminFeedbackService } from './services/admin-feedback-service';
import { CountryService } from './services/country-service';
import { AuthService } from './services/auth-service';
import { FeedbackPromptService } from './services/feedback-prompt-service';
import { FeedbackService } from './services/feedback-service';
import { NoticeFeedService } from './services/notice-feed-service';
import { ReceiptService } from './services/receipt-service';
import { ViewerService } from './services/viewer-service';
import { onAccountChange } from './shared/account-change';
import { APP_VERSION } from './version';

/** Stránky, které se otevírají z menu „Účet" a nemají vlastní položku (Účtenky ji mají). */
const ACCOUNT_SECTION = /^\/(profile|my|moderation|admin)(\/|\?|#|$)/;

/**
 * Menu (Hledání / Zadat cenu / Upozornění / Účtenky / Nastavení / Účet; Účtenky jen pro
 * přihlášené, Upozornění jen v širokém rozvržení) — na
 * mobilním prohlížeči se přes app.css přepne na spodní lištu, stejný princip jako bottom
 * navigation v mobile appce (mobile/.../ui/navigation/AppDestinations.kt). Nepřihlášenému
 * poslední položka vede na features/login, přihlášenému rozbalí volby účtu (profil, příspěvky,
 * administrace podle role, odhlášení) — samostatná stránka účtu na webu není.
 *
 * Patička (`nz-footer`) nese odkazy „O aplikaci"/„Zpětná vazba"/„Podmínky užití"/„Zásady
 * ochrany osobních údajů" na každé stránce — dřív byly schované jen v Nastavení. Přepínače jazyk/země/měna na
 * `/settings` zůstávají (parita s mobilní SettingsScreen.kt), do patičky nejdou. Verze appky
 * v patičce je zároveň odkaz na `/changelog` (features/changelog) — zdroj pravdy pro obojí je
 * kořenový `CHANGELOG.md`/`VERSION`, viz `docs/vydani.md`.
 */
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NzLayoutModule,
    NzMenuModule,
    NzDropdownModule,
    NzIconModule,
    NzBadgeModule,
    TranslocoPipe,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  /** Odznak u „Účtenky" — kolik účtenek má pro vlastníka novinku (receiptSummary.unseenCount). */
  protected readonly receipts = inject(ReceiptService);
  /** Odznak u „Upozornění" — nová upozornění ke zboží přihlášeného od posledního otevření. */
  protected readonly noticeFeed = inject(NoticeFeedService);
  /**
   * Odznak nepřečtených odpovědí správce — u „Zpětná vazba" v patičce a u „Nastavení", kde
   * zpětná vazba v menu bydlí. Do hlavního menu nejde: sedmá položka by ve spodní liště
   * na úzkém displeji zkrátila popisky všech ostatních.
   */
  protected readonly feedback = inject(FeedbackService);
  protected readonly appVersion = APP_VERSION;

  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly message = inject(NzMessageService);
  private readonly viewerService = inject(ViewerService);
  private readonly adminFeedback = inject(AdminFeedbackService);

  /** Identita a role pro menu „Účet"; `null`, dokud se nenačtou nebo když to nejde (offline). */
  protected readonly viewer = signal<Viewer | null>(null);
  protected readonly viewerLoading = signal(false);
  /** Nepřečtené zprávy uživatelů — odznak u administrace zpětné vazby (jen správce). */
  protected readonly adminFeedbackUnread = signal(0);
  protected readonly accountMenuOpen = signal(false);
  protected readonly accountSectionActive = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => ACCOUNT_SECTION.test(event.urlAfterRedirects)),
    ),
    { initialValue: false },
  );
  private readonly accountTrigger = viewChild('accountTrigger', {
    read: ElementRef<HTMLElement>,
  });
  private openedByKeyboard = false;
  private accountLoad = new Subscription();

  constructor() {
    // Nenápadná výzva ke zpětné vazbě počítá dny od PRVNÍHO spuštění appky — služba si ho
    // zapíše při vytvoření, proto už tady, ne až na úvodní stránce hledání.
    inject(FeedbackPromptService);
    // Země účtu se musí převzít hned při startu, ne až s první obrazovkou, která ji potřebuje.
    inject(CountryService);
    // Jiný účet nesmí v menu vidět identitu a role předchozího, ani z opožděné odpovědi.
    onAccountChange((account) => {
      this.accountLoad.unsubscribe();
      this.viewer.set(null);
      this.viewerLoading.set(false);
      this.adminFeedbackUnread.set(0);
      if (account === null) {
        this.accountMenuOpen.set(false);
      } else if (this.accountMenuOpen()) {
        // Účet se vyměnil pod otevřenou nabídkou (přihlášení v jiné záložce).
        this.loadAccount();
      }
    });
  }

  protected onAccountMenuVisibleChange(visible: boolean): void {
    this.accountMenuOpen.set(visible);
    if (visible) {
      this.loadAccount();
      // Nabídka se vykresluje na konci stránky, Tab by se k ní z menu nedostal.
      if (this.openedByKeyboard) {
        setTimeout(() => document.querySelector<HTMLElement>('.account-menu a')?.focus());
      }
    } else if (document.activeElement?.closest('.account-menu')) {
      this.accountTrigger()?.nativeElement.focus();
    }
    this.openedByKeyboard = false;
  }

  /** `li` na rozdíl od tlačítka na Enter/mezerník sám nekliká. */
  protected toggleAccountMenuByKeyboard(event: Event): void {
    event.preventDefault();
    this.openedByKeyboard = !this.accountMenuOpen();
    (event.currentTarget as HTMLElement).click();
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      // Pryč ze stránky, která mohla ukazovat soukromá data.
      next: () => void this.router.navigateByUrl('/'),
      // Obecný text, ne `translateError` — ten by do úvodního bundlu přitáhl popisky všech enumů.
      error: () => this.message.error(this.transloco.translate('errors.generic')),
    });
  }

  /** Při každém otevření znovu (role, odznak); dokud nedorazí nové hodnoty, platí poslední. */
  private loadAccount(): void {
    this.accountLoad.unsubscribe();
    const load = (this.accountLoad = new Subscription());
    this.viewerLoading.set(true);
    load.add(
      this.viewerService.me().subscribe({
        next: (viewer) => {
          this.viewer.set(viewer);
          this.viewerLoading.set(false);
          if (!viewer?.admin) return;
          // Odznak je jen nápověda — chyba (offline) se tiše přejde.
          load.add(
            this.adminFeedback.unreadCount().subscribe({
              next: (count) => this.adminFeedbackUnread.set(count),
              error: () => {},
            }),
          );
        },
        error: () => this.viewerLoading.set(false),
      }),
    );
  }
}
