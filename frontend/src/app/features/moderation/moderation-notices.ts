import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import { ModerationNotice } from '../../models/catalog';
import { NoticeSeverity, NoticeStatus } from '../../models/generated/enums';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { ModerationService } from '../../services/moderation-service';
import {
  NOTICE_KIND_KEYS,
  NOTICE_ORIGIN_KEYS,
  NOTICE_SEVERITY_KEYS,
  NOTICE_STATUS_KEYS,
} from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { regionName } from '../../shared/notice-display';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from './moderation-paging';
import { NoticeEditor, NoticeEditorDone } from './notice-editor';
import {
  NOTICE_STATUS_FILTERS,
  type NoticeQueueFilter,
  SUGGESTED_LINKS_FILTER,
  linkStatusCounts,
  noticeQueueQuery,
  sentimentTagColor,
  sourceHost,
} from './notice-rules';

type ListState = 'loading' | 'ready' | 'error' | 'offline';

/** Hláška po dokončené akci v editoru — editor se zavře a fronta se obnoví. */
const DONE_MESSAGE_KEYS: Record<NoticeEditorDone, string> = {
  published: 'moderation.notices.donePublished',
  rejected: 'moderation.notices.doneRejected',
  withdrawn: 'moderation.notices.doneWithdrawn',
};

/**
 * Záložka „Upozornění" v moderaci (docs/upozorneni.md, „Moderace") — fronta upozornění ke
 * zboží podle stavu a vstup do editoru. Výchozí je fronta návrhů (`DRAFT`): návrhy od agenta
 * i rozpracovaná vlastní upozornění. „Navržené vazby" je fronta vazeb, které agent sám
 * potvrdit nesmí — i u už zveřejněných nálezů.
 *
 * Agent sám zveřejní jen nález z úředního zdroje a se zbožím ho propojí jen při přesné shodě
 * EANu (`autoPublished`, `matchMethod = EAN_EXACT`); všechno ostatní jen navrhuje a rozhoduje
 * moderátor (docs/ai.md).
 */
@Component({
  selector: 'app-moderation-notices',
  imports: [
    FormsModule,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzPaginationModule,
    NzRadioModule,
    NzSpinModule,
    NzTagModule,
    NoticeEditor,
  ],
  providers: [provideTranslocoScope('moderation')],
  templateUrl: './moderation-notices.html',
  styleUrl: './moderation-notices.css',
})
export class ModerationNotices {
  private readonly moderationService = inject(ModerationService);
  private readonly transloco = inject(TranslocoService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly statusFilters = NOTICE_STATUS_FILTERS;
  protected readonly kindKeys = NOTICE_KIND_KEYS;
  protected readonly severityKeys = NOTICE_SEVERITY_KEYS;
  protected readonly originKeys = NOTICE_ORIGIN_KEYS;
  protected readonly statusKeys = NOTICE_STATUS_KEYS;
  protected readonly suggestedLinksFilter = SUGGESTED_LINKS_FILTER;
  protected readonly tagColor = sentimentTagColor;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly high = NoticeSeverity.High;

  private readonly language = inject(LanguageService);

  protected readonly status = signal<NoticeQueueFilter>(NoticeStatus.Draft);
  protected readonly items = signal<ModerationNotice[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageIndex = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly state = signal<ListState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly doneMessage = signal<string | null>(null);

  /** Otevřený editor: `undefined` = zavřený, `null` = nové upozornění. */
  protected readonly editing = signal<ModerationNotice | null | undefined>(undefined);

  /** Řádek fronty — počty vazeb a popisek zdroje se nepočítají v šabloně při každém cyklu. */
  protected readonly rows = computed(() =>
    this.items().map((notice) => ({
      notice,
      links: linkStatusCounts(notice.links),
      source: notice.sourceName ?? sourceHost(notice.sourceUrl),
      // Země zdroje kódem — v řádku fronty stačí, celý název je v editoru.
      country: notice.country,
    })),
  );

  private loadSubscription: Subscription | null = null;

  constructor() {
    // Po návratu připojení se fronta načte sama — offline není chyba (docs/design.md).
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() !== 'ready') this.load();
    });
    inject(DestroyRef).onDestroy(() => this.loadSubscription?.unsubscribe());
    this.load();
  }

  /** `silent` = obnova po uložení v editoru; nepřepne frontu na spinner ani chybu. */
  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    const pageSize = this.pageSize();
    const offset = (this.pageIndex() - 1) * pageSize;
    // Novější dotaz (jiný stav, stránka) ruší starší, ať pozdě doběhlá odpověď nepřepíše frontu.
    this.loadSubscription?.unsubscribe();
    const query = noticeQueueQuery(this.status());
    this.loadSubscription = this.moderationService
      .moderationNotices(query.status, pageSize, offset, query.withSuggestedLinks)
      .subscribe({
        next: (page) => {
          // Stránka za koncem (zveřejnění a zamítnutí návrhy z fronty ubírají) — na poslední.
          const lastPage = Math.max(1, Math.ceil(page.totalCount / pageSize));
          if (this.pageIndex() > lastPage) {
            this.pageIndex.set(lastPage);
            this.load(silent);
            return;
          }
          this.items.set(page.items);
          this.totalCount.set(page.totalCount);
          this.state.set('ready');
        },
        error: (err: unknown) => {
          if (silent) return;
          if (isNetworkError(err)) {
            this.state.set('offline');
            return;
          }
          this.errorMessage.set(translateError(err, this.transloco));
          this.state.set('error');
        },
      });
  }

  protected selectStatus(status: NoticeQueueFilter): void {
    this.status.set(status);
    this.pageIndex.set(1);
    this.doneMessage.set(null);
    this.load();
  }

  protected onPageIndexChange(pageIndex: number): void {
    this.pageIndex.set(pageIndex);
    this.load();
  }

  protected onPageSizeChange(pageSize: number): void {
    this.pageSize.set(pageSize);
    this.pageIndex.set(1);
    this.load();
  }

  protected openNew(): void {
    this.doneMessage.set(null);
    this.editing.set(null);
  }

  protected open(notice: ModerationNotice): void {
    this.doneMessage.set(null);
    this.editing.set(notice);
  }

  protected onEditorClosed(): void {
    this.editing.set(undefined);
  }

  /** Uložení nechá editor otevřený — fronta se jen potichu obnoví (titulek, počty vazeb). */
  protected onEditorSaved(): void {
    this.load(true);
  }

  /** Název země zdroje pro nápovědu u kódu — EU má vlastní překlad. */
  protected countryTitle(code: string): string {
    return (
      regionName(code, INTL_TAGS[this.language.lang()]) ??
      this.transloco.translate('notice.countryEu')
    );
  }

  protected onEditorDone(action: NoticeEditorDone): void {
    this.editing.set(undefined);
    this.doneMessage.set(this.transloco.translate(DONE_MESSAGE_KEYS[action]));
    this.load(true);
  }
}
