import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import type { ProductNotice } from '../../models/catalog';
import type { NoticeKind, NoticeSentiment } from '../../models/generated/enums';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { NoticeService } from '../../services/notice-service';
import { NOTICE_KIND_KEYS, NOTICE_SENTIMENT_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { NoticeBadge } from '../../shared/notice-badge';
import {
  isHighNotice,
  isLongNoticeBody,
  noticeAlertType,
  noticeToneClass,
  noticeChainOnlyNames,
  noticeProducts,
  noticeScopeText,
  noticeScopesForProduct,
  noticeSourceHref,
  noticeSourceLabel,
  noticeTone,
  noticeValidityText,
} from '../../shared/notice-display';
import { ProductThumb } from '../../shared/product-thumb';
import {
  DEFAULT_NOTICE_LIST_FILTER,
  NOTICE_LIST_PAGE_SIZE,
  NOTICE_SENTIMENT_FILTERS,
  type NoticeListFilter,
  isFiltered,
  kindsForSentiment,
  lastNoticePage,
  noticeListFilterFromParams,
  noticeListParams,
  sameNoticeListFilter,
  withKind,
  withSentiment,
} from './notice-list-filter';

type ListState = 'loading' | 'ready' | 'error' | 'offline';

/** Kolik zboží z vazeb se ukáže u sbalené položky — zbytek po „Zobrazit celé". */
const COLLAPSED_PRODUCTS = 3;

/**
 * Veřejný seznam aktivních upozornění ke zboží (docs/upozorneni.md, fáze 3) — stažení
 * z prodeje, nálezy úřadů, výsledky testů a ocenění, nejnovější první. Filtr sentimentu a druhu
 * a stránka jsou v URL (`notice-list-filter.ts`). Upozornění zveřejňuje moderátor podle zdroje,
 * appka sama nic netvrdí, proto má každá položka odkaz na zdroj.
 *
 * Dotaz nemá anonymní variantu (upozornění jsou veřejná), takže prošlý token tu prázdný
 * seznam nezpůsobí — prázdný stav je skutečně „nic aktivního není".
 */
@Component({
  selector: 'app-notices-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzPaginationModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    NoticeBadge,
    ProductThumb,
  ],
  providers: [provideTranslocoScope('notices')],
  templateUrl: './notices-page.html',
  styleUrl: './notices-page.css',
})
export class NoticesPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly noticeService = inject(NoticeService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly sentimentFilters = NOTICE_SENTIMENT_FILTERS;
  protected readonly kindKeys = NOTICE_KIND_KEYS;
  protected readonly sentimentKeys = NOTICE_SENTIMENT_KEYS;
  protected readonly pageSize = NOTICE_LIST_PAGE_SIZE;

  protected readonly filter = signal<NoticeListFilter>(DEFAULT_NOTICE_LIST_FILTER);
  protected readonly items = signal<ProductNotice[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly state = signal<ListState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  /** Rozbalené položky (celý text, všechno zboží) — podle id upozornění. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected readonly kindOptions = computed(() => kindsForSentiment(this.filter().sentiment));
  protected readonly filtered = computed(() => isFiltered(this.filter()));

  /** Položka seznamu — výpočty z vazeb se nedělají v šabloně při každém cyklu. */
  protected readonly rows = computed(() =>
    this.items().map((notice) => {
      const tone = noticeTone(notice);
      const products = noticeProducts(notice).map((product) => ({
        product,
        scopes: noticeScopesForProduct(notice, product.id).map(noticeScopeText),
      }));
      return {
        notice,
        tone,
        high: isHighNotice(notice),
        tagColor: noticeAlertType(tone),
        tagClass: noticeToneClass(tone),
        products,
        chainNames: noticeChainOnlyNames(notice),
        sourceHref: noticeSourceHref(notice),
        sourceLabel: noticeSourceLabel(notice) ?? '',
        expandable: isLongNoticeBody(notice.body) || products.length > COLLAPSED_PRODUCTS,
      };
    }),
  );

  private loadSubscription: Subscription | null = null;

  constructor() {
    // První hodnota přijde hned — tím se seznam poprvé načte. Filtr i stránka jdou přes URL.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.filter.set(noticeListFilterFromParams(params));
      this.load();
    });
    // Po návratu připojení se seznam načte sám — offline není chyba (docs/design.md).
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() !== 'ready') this.load();
    });
    inject(DestroyRef).onDestroy(() => this.loadSubscription?.unsubscribe());
  }

  protected load(): void {
    // Bez kontroly signálu online předem: požadavek bez sítě skončí hned (status 0) a ruční
    // „Zkusit znovu" tak pozná i zastaralý offline stav.
    this.state.set('loading');
    const filter = this.filter();
    // Novější dotaz (jiný filtr, stránka) ruší starší, ať pozdě doběhlá odpověď nepřepíše seznam.
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.noticeService
      .productNotices(
        filter.kind,
        filter.sentiment,
        NOTICE_LIST_PAGE_SIZE,
        (filter.page - 1) * NOTICE_LIST_PAGE_SIZE,
      )
      .subscribe({
        next: (page) => {
          const lastPage = lastNoticePage(page.totalCount);
          if (filter.page > lastPage) {
            this.navigate({ ...filter, page: lastPage });
            return;
          }
          this.items.set(page.items);
          this.totalCount.set(page.totalCount);
          this.expanded.set(new Set());
          this.state.set('ready');
        },
        error: (err: unknown) => {
          if (isNetworkError(err)) {
            this.state.set('offline');
            return;
          }
          this.errorMessage.set(translateError(err, this.transloco));
          this.state.set('error');
        },
      });
  }

  protected selectSentiment(sentiment: NoticeSentiment | null): void {
    this.navigate(withSentiment(this.filter(), sentiment));
  }

  protected selectKind(kind: NoticeKind | null): void {
    this.navigate(withKind(this.filter(), kind));
  }

  protected resetFilter(): void {
    this.navigate(DEFAULT_NOTICE_LIST_FILTER);
  }

  protected onPageIndexChange(page: number): void {
    this.navigate({ ...this.filter(), page });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  /**
   * Volba jde přes URL — načte ji odběr `queryParamMap`, stejně jako odkaz zvenku. Bez historie:
   * „Zpět" vede pryč ze seznamu, ne o volbu filtru zpět.
   */
  private navigate(filter: NoticeListFilter): void {
    if (sameNoticeListFilter(filter, this.filter())) {
      // Stejná adresa by navigaci nespustila.
      this.load();
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: noticeListParams(filter),
      replaceUrl: true,
    });
  }

  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  protected toggleExpanded(id: string): void {
    const next = new Set(this.expanded());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.expanded.set(next);
  }

  protected visibleProducts<T>(products: readonly T[], id: string): readonly T[] {
    return this.isExpanded(id) ? products : products.slice(0, COLLAPSED_PRODUCTS);
  }

  protected hiddenProductCount(total: number, id: string): number {
    return this.isExpanded(id) ? 0 : Math.max(0, total - COLLAPSED_PRODUCTS);
  }

  /** Datum podle jazyka appky — metoda, ne computed (přepnutí jazyka nemění signál položek). */
  protected validity(notice: ProductNotice) {
    return noticeValidityText(notice, (iso) => this.format.date(iso));
  }

  /** „Lidl a Albert" / „Lidl, Albert a Penny" podle jazyka — `Intl.ListFormat`, ne vlastní spojky. */
  protected chainList(names: readonly string[]): string {
    try {
      return new Intl.ListFormat(INTL_TAGS[this.language.lang()], {
        style: 'long',
        type: 'conjunction',
      }).format(names);
    } catch {
      return names.join(', ');
    }
  }
}
