import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import { RetailChain } from '../../models/catalog';
import { isNetworkError } from '../../services/connectivity-service';
import { CountryService } from '../../services/country-service';
import { FormatService } from '../../services/format-service';
import { ProductService } from '../../services/product-service';
import { StoreService } from '../../services/store-service';
import { classifyCodeQuery } from '../../shared/code-query';
import { NET_CONTENT_UOM_KEYS, NOTICE_MATCH_METHOD_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { ProductThumb } from '../../shared/product-thumb';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import {
  NOTICE_LOT_MAX,
  NoticeLinkDraft,
  NoticeLinkProduct,
  displayGtin,
  hasUnscopedProductLink,
  linkProblems,
} from './notice-rules';

/** Stejný debounce jako našeptávač zboží u účtenky a cíl sloučení v moderaci. */
const SEARCH_DEBOUNCE_MS = 300;
/** Kratší dotaz by podobnostní hledání (pg_trgm) zahltil šumem. */
const SEARCH_MIN_LENGTH = 2;
const SEARCH_LIMIT = 8;
/** Kurátorský číselník řetězců je malý — server stejně ořízne na 50 (`ChainCatalogService`). */
const CHAIN_LIMIT = 50;

type SearchState = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

/**
 * Vazby upozornění na zboží a řetězce v editoru (docs/upozorneni.md, „Vazby") — seznam
 * s potvrzením, řetězcem a šarží a přidání zboží z katalogu.
 *
 * **Raději žádná vazba než špatná**: zboží se přidává jen z katalogu — podle názvu
 * (`productSuggestions`, stejně jako cíl sloučení v moderaci) nebo podle EANu ze zdroje
 * (`productLookupByCode`); EAN, který katalog nezná, se k založení nenabízí. Vazba přidaná
 * moderátorem je potvrzená rovnou (vybral ji člověk), návrhy agenta přicházejí nepotvrzené —
 * sám potvrdit smí agent jen přesnou shodu EANu z úředního zdroje (`matchMethod`). Nepotvrzená
 * vazba zůstane návrhem i u zveřejněného upozornění; uživatelé ji neuvidí.
 *
 * Stav vazeb drží editor (`linksChange` vrací celý nový seznam), tady žije jen hledání.
 */
@Component({
  selector: 'app-notice-links',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoDirective,
    TranslocoPipe,
    NzButtonModule,
    NzIconModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    ProductThumb,
    ReceiptItemTag,
  ],
  providers: [provideTranslocoScope('moderation')],
  templateUrl: './notice-links.html',
  styleUrl: './notice-links.css',
})
export class NoticeLinks implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly storeService = inject(StoreService);
  private readonly countryService = inject(CountryService);
  private readonly transloco = inject(TranslocoService);
  private readonly format = inject(FormatService);

  readonly links = input.required<NoticeLinkDraft[]>();
  readonly readOnly = input(false);
  /**
   * Dočasně zamčeno (editor právě ukládá nebo zveřejňuje). Na rozdíl od `readOnly` ovládání
   * neschová — jen ho vypne, ať změna během požadavku nezmizí s odpovědí serveru.
   */
  readonly disabled = input(false);
  readonly linksChange = output<NoticeLinkDraft[]>();

  protected readonly isReceiptItem = isReceiptItem;
  protected readonly matchMethodKeys = NOTICE_MATCH_METHOD_KEYS;
  protected readonly lotMax = NOTICE_LOT_MAX;
  protected readonly locked = computed(() => this.readOnly() || this.disabled());
  protected readonly linkIssues = computed(() => linkProblems(this.links()));

  protected readonly searchQuery = signal('');
  protected readonly searchState = signal<SearchState>('idle');
  protected readonly searchResults = signal<NoticeLinkProduct[]>([]);
  /** EAN, který katalog nezná — upozornění jde navázat jen na zboží z katalogu. */
  protected readonly searchUnknownCode = signal<string | null>(null);
  protected readonly searchScaleCode = signal(false);
  protected readonly searchError = signal<string | null>(null);
  /** Zboží z hledání už bylo navázané bez řetězce — druhá stejná vazba by se jen zahodila. */
  protected readonly searchAlreadyLinked = signal(false);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchSubscription: Subscription | null = null;

  private readonly chainResults = signal<RetailChain[]>([]);
  protected readonly chainSearching = signal(false);
  protected readonly chainsFailed = signal(false);
  private chainQuery = '';
  private chainTimer?: ReturnType<typeof setTimeout>;
  private chainSubscription: Subscription | null = null;
  /** Nabídka řetězců — výsledek hledání a k tomu řetězce už vybrané ve vazbách, ať select
   *  vybranou hodnotu vždy umí pojmenovat. */
  protected readonly chainOptions = computed(() => {
    const byId = new Map<string, RetailChain>();
    for (const link of this.links()) {
      if (link.chain) byId.set(link.chain.id, link.chain);
    }
    for (const chain of this.chainResults()) byId.set(chain.id, chain);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  });

  private newLinkCounter = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.searchTimer);
      clearTimeout(this.chainTimer);
      this.searchSubscription?.unsubscribe();
      this.chainSubscription?.unsubscribe();
    });
  }

  ngOnInit(): void {
    if (!this.readOnly()) this.searchChains('');
  }

  // --- úpravy vazeb

  protected updateLink(key: string, changes: Partial<NoticeLinkDraft>): void {
    if (this.locked()) return;
    this.linksChange.emit(
      this.links().map((link) => (link.key === key ? { ...link, ...changes } : link)),
    );
  }

  protected removeLink(key: string): void {
    if (this.locked()) return;
    this.linksChange.emit(this.links().filter((link) => link.key !== key));
  }

  protected setLinkChain(key: string, chainId: string | null): void {
    const chain = chainId ? (this.chainOptions().find((c) => c.id === chainId) ?? null) : null;
    this.updateLink(key, { chain });
  }

  protected isLinked(product: NoticeLinkProduct): boolean {
    return hasUnscopedProductLink(this.links(), product.id);
  }

  protected addProduct(product: NoticeLinkProduct): void {
    if (this.locked()) return;
    if (this.isLinked(product)) {
      this.searchAlreadyLinked.set(true);
      return;
    }
    this.searchAlreadyLinked.set(false);
    this.linksChange.emit([...this.links(), this.newLink({ product })]);
  }

  /** Vazba jen na řetězec (problém řetězce bez konkrétního zboží) — řetězec se vybere v ní. */
  protected addChainOnlyLink(): void {
    if (this.locked()) return;
    this.linksChange.emit([...this.links(), this.newLink({})]);
  }

  private newLink(values: Partial<NoticeLinkDraft>): NoticeLinkDraft {
    this.newLinkCounter += 1;
    return {
      key: `new-${this.newLinkCounter}`,
      product: null,
      chain: null,
      lotText: '',
      confirmed: true,
      confidence: null,
      reason: null,
      matchMethod: null,
      ...values,
    };
  }

  /** Značka · gramáž · EAN — ať moderátor pozná správnou variantu bez otevírání detailu. */
  protected productMeta(product: NoticeLinkProduct): string {
    const parts: string[] = [];
    if (product.brand) parts.push(product.brand.name);
    if (product.netContentValue != null && product.netContentUom) {
      parts.push(
        `${this.format.number(product.netContentValue)} ${this.transloco.translate(
          NET_CONTENT_UOM_KEYS[product.netContentUom],
        )}`,
      );
    }
    const ean = displayGtin(product.gtin);
    if (ean) parts.push(this.transloco.translate('moderation.notices.link.ean', { code: ean }));
    return parts.join(' · ');
  }

  protected confidencePercent(confidence: number): string {
    return this.format.number(Math.round(confidence * 100), 0);
  }

  // --- hledání zboží

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.searchAlreadyLinked.set(false);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), SEARCH_DEBOUNCE_MS);
  }

  /**
   * Stejné rozlišení dotazu jako hledání zboží jinde v appce (`classifyCodeQuery`): globální
   * EAN se hledá podle kódu v katalogu, kód z váhy obchodu se odmítne, zbytek podle názvu.
   */
  protected search(): void {
    clearTimeout(this.searchTimer);
    this.searchSubscription?.unsubscribe();
    this.searchUnknownCode.set(null);
    this.searchScaleCode.set(false);
    this.searchError.set(null);
    const query = this.searchQuery().trim();
    const classified = classifyCodeQuery(query);
    if (classified.kind === 'scale') {
      this.searchResults.set([]);
      this.searchScaleCode.set(true);
      this.searchState.set('ready');
      return;
    }
    if (classified.kind === 'text' && query.length < SEARCH_MIN_LENGTH) {
      this.searchResults.set([]);
      this.searchState.set('idle');
      return;
    }
    this.searchState.set('loading');
    if (classified.kind === 'ean') {
      this.searchSubscription = this.productService.lookupByCode(classified.code).subscribe({
        next: (result) => {
          const product = result.status === 'EXISTING' ? result.product : null;
          this.searchResults.set(product ? [product] : []);
          this.searchUnknownCode.set(product ? null : classified.code);
          this.searchState.set('ready');
        },
        error: (err: unknown) => this.searchFailed(err),
      });
      return;
    }
    this.searchSubscription = this.productService.suggestions(query, null, SEARCH_LIMIT).subscribe({
      next: (products) => {
        this.searchResults.set(products);
        this.searchState.set('ready');
      },
      error: (err: unknown) => this.searchFailed(err),
    });
  }

  private searchFailed(err: unknown): void {
    if (isNetworkError(err)) {
      this.searchState.set('offline');
      return;
    }
    this.searchError.set(translateError(err, this.transloco));
    this.searchState.set('error');
  }

  // --- hledání řetězců

  protected onChainSearch(query: string): void {
    clearTimeout(this.chainTimer);
    this.chainTimer = setTimeout(() => this.searchChains(query), SEARCH_DEBOUNCE_MS);
  }

  /** Po zavření nabídky zůstane poslední filtr — při dalším otevření se nabídne zase celá. */
  protected onChainOpenChange(open: boolean): void {
    if (open && this.chainQuery) this.searchChains('');
  }

  private searchChains(query: string): void {
    this.chainQuery = query.trim();
    this.chainSubscription?.unsubscribe();
    this.chainSearching.set(true);
    this.chainsFailed.set(false);
    this.chainSubscription = this.storeService
      .chains(this.chainQuery || null, this.countryService.country(), CHAIN_LIMIT)
      .subscribe({
        next: (chains) => {
          this.chainResults.set(chains);
          this.chainSearching.set(false);
        },
        // Nabídka řetězců jen pomáhá — vybrané řetězce vazeb zůstávají vidět i bez ní.
        error: () => {
          this.chainsFailed.set(true);
          this.chainSearching.set(false);
        },
      });
  }
}
