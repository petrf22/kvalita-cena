import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTreeSelectModule } from 'ng-zorro-antd/tree-select';
import { Observable, Subscription, map } from 'rxjs';
import type { LeafletItem, LeafletPageImage, LeafletProduct } from '../../models/catalog';
import {
  LeafletItemStatus,
  PriceKind,
  ProductScope,
  ProductStatus,
  QuantityBasis,
} from '../../models/generated/enums';
import { isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { LeafletService } from '../../services/leaflet-service';
import { ProductService } from '../../services/product-service';
import { CategoryOption, buildCategoryTree, categoryBreadcrumb } from '../../shared/category-tree';
import { classifyCodeQuery } from '../../shared/code-query';
import {
  LEAFLET_ITEM_STATUS_KEYS,
  NET_CONTENT_UOM_KEYS,
  PRICE_KIND_KEYS,
} from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { leafletPriceText } from '../../shared/leaflet-price';
import { toIsoDate } from '../../shared/price-rows';
import { ProductThumb } from '../../shared/product-thumb';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import { LeafletPageImages } from './leaflet-page-images';
import {
  LEAFLET_BRAND_MAX,
  LEAFLET_NAME_MAX,
  LEAFLET_PRICE_KINDS,
  LEAFLET_UOM_CHOICES,
  LeafletItemDraft,
  MULTIBUY_MAX_QTY,
  MULTIBUY_MIN_QTY,
  confidenceLevel,
  cropView,
  itemApproveProblems,
  isoDateCache,
  itemSaveProblems,
  paddedBbox,
  productFitsLeafletChain,
} from './leaflet-rules';

/** Akce položky, která právě běží — tlačítko ukáže načítání, ostatní se zamknou. */
export type LeafletItemBusy = 'save' | 'approve' | 'skip' | 'reset' | 'withdraw';

/** Stejný debounce jako hledání zboží u vazeb upozornění a u účtenky. */
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MIN_LENGTH = 2;
const SEARCH_LIMIT = 8;
/** Okraj kolem výřezu v náhledu (relativně ke stránce) — kontext kolem cenovky. */
const CROP_PAD = 0.02;
/** Strop výšky náhledu výřezu v px — rozměr komponenty, ne rozestup. */
const CROP_MAX_HEIGHT = 220;

type SearchState = 'idle' | 'loading' | 'ready' | 'error' | 'offline';

/**
 * Úprava jedné položky letáku (docs/letaky.md, „Moderace", krok 2–3): výřez stránky a text,
 * který model přečetl, vedle editovatelných polí; volba zboží z kandidátů serveru, z katalogu
 * nebo „Nové zboží"; schválit / přeskočit / vrátit.
 *
 * Koncept drží stránka detailu (`draft` / `draftChange`), ať přežije přepnutí na jinou
 * položku; tady žije jen hledání v katalogu. Uložení a změnu stavu volá stránka.
 */
@Component({
  selector: 'app-leaflet-item-editor',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    NzTreeSelectModule,
    ProductThumb,
    ReceiptItemTag,
  ],
  templateUrl: './leaflet-item-editor.html',
  styleUrls: ['./leaflet-common.css', './leaflet-item-editor.css'],
})
export class LeafletItemEditor {
  private readonly leafletService = inject(LeafletService);
  private readonly productService = inject(ProductService);
  private readonly transloco = inject(TranslocoService);
  private readonly language = inject(LanguageService);
  private readonly images = inject(LeafletPageImages);
  protected readonly format = inject(FormatService);

  /** Uložená položka; `null` = nová, ručně přidaná položka. */
  readonly item = input<LeafletItem | null>(null);
  readonly draft = input.required<LeafletItemDraft>();
  readonly dirty = input(false);
  readonly editable = input(false);
  /** Schválený leták — u položky odkaz na zboží a stažení zveřejněné akce. */
  readonly published = input(false);
  readonly withdrawn = input(false);
  readonly currency = input.required<string>();
  /** Řetězec letáku — nabídka zboží z katalogu ukáže jen zboží, které smí nést jeho akci. */
  readonly chainId = input<string | null>(null);
  readonly categories = input<readonly CategoryOption[]>([]);
  readonly page = input<LeafletPageImage | null>(null);
  readonly minConfidence = input<number | null>(null);
  readonly busy = input<LeafletItemBusy | null>(null);
  readonly error = input<string | null>(null);

  readonly draftChange = output<LeafletItemDraft>();
  readonly save = output<void>();
  readonly discard = output<void>();
  readonly statusChange = output<LeafletItemStatus>();
  readonly withdraw = output<void>();

  protected readonly priceKinds = LEAFLET_PRICE_KINDS;
  protected readonly priceKindKeys = PRICE_KIND_KEYS;
  protected readonly uomChoices = LEAFLET_UOM_CHOICES;
  protected readonly uomKeys = NET_CONTENT_UOM_KEYS;
  protected readonly statusKeys = LEAFLET_ITEM_STATUS_KEYS;
  protected readonly nameMax = LEAFLET_NAME_MAX;
  protected readonly brandMax = LEAFLET_BRAND_MAX;
  protected readonly multibuyMin = MULTIBUY_MIN_QTY;
  protected readonly multibuyMax = MULTIBUY_MAX_QTY;
  protected readonly multibuy = PriceKind.Multibuy;
  protected readonly perKg = QuantityBasis.PerKg;
  protected readonly perL = QuantityBasis.PerL;
  protected readonly pending = LeafletItemStatus.Pending;
  protected readonly approvedStatus = LeafletItemStatus.Approved;
  protected readonly skippedStatus = LeafletItemStatus.Skipped;
  protected readonly isReceiptItem = isReceiptItem;
  protected readonly toDate = isoDateCache();

  protected readonly saveProblems = computed(() => itemSaveProblems(this.draft()));
  protected readonly approveProblems = computed(() => itemApproveProblems(this.draft()));
  protected readonly locked = computed(() => !this.editable() || this.busy() !== null);

  protected readonly confidence = computed(() => {
    const value = this.item()?.confidence;
    if (value == null) return null;
    const threshold = this.minConfidence() ?? 0.85;
    return { percent: Math.round(value * 100), level: confidenceLevel(value, threshold) };
  });

  /** Náhled výřezu stránky — porovnání s rozpoznaným textem bez hledání v prohlížeči. */
  protected readonly crop = computed(() => {
    const bbox = this.item()?.bbox;
    const page = this.page();
    const slot = this.images.slot(page);
    if (!bbox || !page || slot?.state !== 'ready' || !slot.url) return null;
    const view = cropView(paddedBbox(bbox, CROP_PAD), page, CROP_MAX_HEIGHT);
    return view ? { ...view, backgroundImage: `url("${slot.url}")` } : null;
  });
  protected readonly cropSlot = computed(() =>
    this.item()?.bbox ? this.images.slot(this.page()) : null,
  );

  protected readonly categoryTree = computed(() =>
    buildCategoryTree(this.categories(), INTL_TAGS[this.language.lang()]),
  );
  protected readonly categoryDisplayWith = (node: { key: string }): string =>
    categoryBreadcrumb(node.key, this.categories());

  /** Zboží k výběru: zvolené (když není mezi kandidáty) a kandidáti serveru podle shody. */
  protected readonly productOptions = computed(() => {
    const item = this.item();
    const chosen = this.draft().product;
    const candidates = (item?.candidates ?? []).map((c) => ({
      product: c.product,
      score: c.score,
    }));
    if (chosen && !candidates.some((c) => c.product.id === chosen.id)) {
      return [{ product: chosen, score: null as number | null }, ...candidates];
    }
    return candidates as { product: LeafletProduct; score: number | null }[];
  });

  protected readonly searchQuery = signal('');
  protected readonly searchState = signal<SearchState>('idle');
  protected readonly searchResults = signal<LeafletProduct[]>([]);
  protected readonly searchError = signal<string | null>(null);
  protected readonly searchScaleCode = signal(false);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchSubscription: Subscription | null = null;

  constructor() {
    effect(() => {
      const page = this.item()?.bbox ? this.page() : null;
      untracked(() => this.images.ensure(page));
    });
    // Jiná položka = jiné hledání; výsledky předchozí položky by tu jen mátly.
    effect(() => {
      this.item()?.id;
      untracked(() => this.resetSearch());
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.searchTimer);
      this.searchSubscription?.unsubscribe();
    });
  }

  protected patch(changes: Partial<LeafletItemDraft>): void {
    if (this.locked()) return;
    this.draftChange.emit({ ...this.draft(), ...changes });
  }

  /** Jednotka gramáže: prázdná volba smaže i číslo — dvojice nikdy nezůstane rozpojená. */
  protected onUomChange(uom: LeafletItemDraft['netContentUom']): void {
    this.patch(uom ? { netContentUom: uom } : { netContentUom: null, netContentValue: null });
  }

  protected onOwnValidityChange(on: boolean): void {
    this.patch(on ? { ownValidity: true } : { ownValidity: false, validFrom: null, validTo: null });
  }

  protected onDateChange(field: 'validFrom' | 'validTo', date: Date | null): void {
    this.patch({ [field]: date ? toIsoDate(date) : null });
  }

  protected chooseProduct(product: LeafletProduct): void {
    this.patch({ product, createProduct: false });
  }

  protected chooseNewProduct(): void {
    this.patch({ product: null, createProduct: true });
  }

  protected clearProductChoice(): void {
    this.patch({ product: null, createProduct: false });
  }

  protected isChosen(product: LeafletProduct): boolean {
    return this.draft().product?.id === product.id;
  }

  /** Značka · gramáž · kategorie · rozsah — ať moderátor pozná variantu bez otevírání detailu. */
  protected productMeta(product: LeafletProduct): string {
    const parts: string[] = [];
    if (product.brand) parts.push(product.brand.name);
    if (product.netContentValue != null && product.netContentUom) {
      parts.push(
        `${this.format.number(product.netContentValue)} ${this.transloco.translate(
          NET_CONTENT_UOM_KEYS[product.netContentUom],
        )}`,
      );
    }
    parts.push(product.category.name);
    if (product.catalogScope === ProductScope.Chain && product.scopeChain) {
      parts.push(product.scopeChain.name);
    }
    if (product.status === ProductStatus.Draft) {
      parts.push(this.transloco.translate('moderation.leaflets.item.productUnconfirmed'));
    }
    return parts.join(' · ');
  }

  protected percent(score: number): string {
    return this.format.number(Math.round(score * 100), 0);
  }

  /** Cena položky ve stejném tvaru jako u zboží (u množstevní slevy „3 za 45 Kč"). */
  protected priceText(): string | null {
    const draft = this.draft();
    return leafletPriceText(
      draft,
      this.currency(),
      (amount, currency) => this.format.money(amount, currency),
      (qty, total) => this.transloco.translate('moderation.leaflets.multibuyPrice', { qty, total }),
    );
  }

  protected netContentText(): string | null {
    const draft = this.draft();
    if (draft.variableWeight) {
      const basis = this.transloco.translate(
        draft.quantityBasis === QuantityBasis.PerL
          ? 'moderation.leaflets.item.perL'
          : 'moderation.leaflets.item.perKg',
      );
      return `${this.transloco.translate('moderation.leaflets.item.variableWeight')} · ${basis}`;
    }
    if (draft.netContentUom == null || draft.netContentValue == null) return null;
    return `${this.format.number(draft.netContentValue)} ${this.transloco.translate(
      NET_CONTENT_UOM_KEYS[draft.netContentUom],
    )}`;
  }

  // --- hledání v katalogu

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), SEARCH_DEBOUNCE_MS);
  }

  /**
   * Stejné rozlišení dotazu jako hledání zboží jinde v appce (`classifyCodeQuery`): EAN se
   * hledá podle kódu v katalogu, kód z váhy obchodu se odmítne, zbytek podle názvu.
   */
  protected search(): void {
    clearTimeout(this.searchTimer);
    this.searchSubscription?.unsubscribe();
    this.searchError.set(null);
    this.searchScaleCode.set(false);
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
    const request$: Observable<LeafletProduct[]> =
      classified.kind === 'ean'
        ? this.productService
            .lookupByCode(classified.code)
            .pipe(
              map((result) =>
                result.status === 'EXISTING' && result.product ? [result.product] : [],
              ),
            )
        : this.leafletService.productSuggestions(query, SEARCH_LIMIT);
    this.searchSubscription = request$.subscribe({
      next: (products) => {
        const chainId = this.chainId();
        this.searchResults.set(products.filter((p) => productFitsLeafletChain(p, chainId)));
        this.searchState.set('ready');
      },
      error: (err: unknown) => {
        if (isNetworkError(err)) {
          this.searchState.set('offline');
          return;
        }
        this.searchError.set(translateError(err, this.transloco));
        this.searchState.set('error');
      },
    });
  }

  private resetSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchSubscription?.unsubscribe();
    this.searchQuery.set('');
    this.searchResults.set([]);
    this.searchError.set(null);
    this.searchScaleCode.set(false);
    this.searchState.set('idle');
  }
}
