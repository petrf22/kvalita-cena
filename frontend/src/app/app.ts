import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { AuthService } from './services/auth-service';
import { FeedbackPromptService } from './services/feedback-prompt-service';
import { FeedbackService } from './services/feedback-service';
import { NoticeFeedService } from './services/notice-feed-service';
import { ReceiptService } from './services/receipt-service';
import { APP_VERSION } from './version';

/**
 * Menu (Hledání / Zadat cenu / Upozornění / Účtenky / Nastavení / Účet; Účtenky jen pro
 * přihlášené, Upozornění jen v širokém rozvržení) — na
 * mobilním prohlížeči se přes app.css přepne na spodní lištu, stejný princip jako bottom
 * navigation v mobile appce (mobile/.../ui/navigation/AppDestinations.kt). Přihlášení/odhlášení řeší features/login,
 * ne hlavička (dřív tam bylo tlačítko dvakrát — v hlavičce i na stránce).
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

  constructor() {
    // Nenápadná výzva ke zpětné vazbě počítá dny od PRVNÍHO spuštění appky — služba si ho
    // zapíše při vytvoření, proto už tady, ne až na úvodní stránce hledání.
    inject(FeedbackPromptService);
  }
}
