import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TranslocoDirective, TranslocoPipe, provideTranslocoScope } from '@jsverse/transloco';
import type { NzTreeNode } from 'ng-zorro-antd/core/tree';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTreeSelectModule } from 'ng-zorro-antd/tree-select';
import {
  ProductLookupResult,
  ProductSearchItem,
  ProductSort,
  SearchFacets,
} from '../../models/catalog';
import type { CategoriesQuery } from '../../models/generated/graphql';
import { CountryService } from '../../services/country-service';
import { INTL_TAGS, LanguageService } from '../../services/language-service';
import { ProductService } from '../../services/product-service';
import { buildCategoryTree, categoryBreadcrumb } from '../../shared/category-tree';
import { CodeQuery, classifyCodeQuery } from '../../shared/code-query';
import { PRODUCT_SORT_KEYS } from '../../shared/enum-labels';
import { MoneyPipe } from '../../shared/money.pipe';
import { ProductThumb, usesExternalImageFallback } from '../../shared/product-thumb';
import { QualityBadge } from '../../shared/quality-badge';
import { ReceiptItemTag, isReceiptItem } from '../../shared/receipt-item-tag';
import { RelativeDatePipe } from '../../shared/relative-date.pipe';
import { storeLabel } from '../../shared/store-label';
import { BarcodeScanner } from '../product-form/barcode-scanner';

type CategoryOption = CategoriesQuery['categories'][number];

const PAGE_SIZE = 20;
// Musí sedět s breakpointem v search-page.css (@media max-width: 767px).
const DESKTOP_QUERY = '(min-width: 768px)';

// Pořadí zobrazení ve filtru — hodnoty samotné (a jejich popisky) drží PRODUCT_SORT_KEYS,
// jediný zdroj pravdy nad generovaným enumem (docs/lokalizace.md).
const SORT_ORDER = ['REPORT_COUNT', 'PRICE_ASC', 'QUALITY', 'LAST_REPORTED', 'NAME'] as const;

/**
 * Hledání s filtrem obchod/město a řazením (viz zadání) — mobilní protějšek:
 * mobile ui/search/SearchScreen.kt. Filtry i řazení jsou serverové, ne klientské — data jsou
 * stránkovaná, klientské řazení by řadilo jen viditelnou stránku.
 */
@Component({
  selector: 'app-search-page',
  imports: [
    BarcodeScanner,
    NzModalModule,
    FormsModule,
    RouterLink,
    NzInputModule,
    NzButtonModule,
    NzTableModule,
    NzIconModule,
    NzEmptyModule,
    NzSelectModule,
    NzPaginationModule,
    NzTagModule,
    NzTreeSelectModule,
    ProductThumb,
    QualityBadge,
    ReceiptItemTag,
    RelativeDatePipe,
    MoneyPipe,
    TranslocoDirective,
    TranslocoPipe,
  ],
  providers: [provideTranslocoScope('search')],
  templateUrl: './search-page.html',
  styleUrl: './search-page.css',
})
export class SearchPage {
  private readonly productService = inject(ProductService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  protected readonly countryService = inject(CountryService);
  protected readonly storeLabel = storeLabel;
  protected readonly isReceiptItem = isReceiptItem;

  protected readonly sortOrder = SORT_ORDER;
  protected readonly sortKeys = PRODUCT_SORT_KEYS;

  protected readonly query = signal('');
  protected readonly storeId = signal<string | null>(null);
  protected readonly city = signal<string | null>(null);
  protected readonly categoryId = signal<string | null>(null);
  protected readonly sort = signal<ProductSort>('REPORT_COUNT');
  protected readonly pageIndex = signal(1);
  protected readonly activeFilterCount = computed(
    () => [this.storeId(), this.city(), this.categoryId()].filter((value) => value != null).length,
  );

  protected readonly items = signal<ProductSearchItem[]>([]);
  /** Aspoň jeden řádek ukazuje obrázek z Open Food Facts místo vlastní fotky — atribuce zdroje
   *  se do řádku tabulky nevejde, appka ji proto shrne jednou pod celý seznam (ODbL). */
  protected readonly showExternalImageNote = computed(() =>
    this.items().some((item) => usesExternalImageFallback(item.product)),
  );
  protected readonly totalCount = signal(0);
  protected readonly loading = signal(false);
  protected readonly hasSearched = signal(false);
  /** Otevřený skener čárového kódu u vyhledávacího pole. */
  protected readonly scanning = signal(false);
  /** Jak se naposledy hledalo — EAN bez výsledku nabídne založení zboží s tím kódem. */
  protected readonly searchedCode = signal<CodeQuery>({ kind: 'text' });
  /** Co o EANu bez výsledku ví katalog a Open Food Facts (`productLookupByCode`). */
  protected readonly codeLookup = signal<ProductLookupResult['status'] | null>(null);
  private lookupRequest: Subscription | null = null;
  protected readonly facets = signal<SearchFacets>({ stores: [], cities: [] });
  protected readonly categories = signal<CategoryOption[]>([]);

  /** Řídí desktop/mobil větev v šabloně (tabulka vs. karty výsledků, panel filtrů) — čistě
   *  CSS `display: none` by u výsledků obě verze zbytečně zdvojilo v DOM (2× fetch obrázků) a
   *  u `<details>` panelu filtrů by nefungovalo vůbec: zavřený `<details>` skrývá obsah nativně,
   *  bez ohledu na CSS `display` potomků, takže "vždy rozbalené na desktopu" musí jít přes `open`. */
  protected readonly isDesktopViewport = signal(
    typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches,
  );
  /** Stav rozbalení panelu filtrů na mobilu (na desktopu je vždy otevřený, summary schovaná CSS). */
  private readonly filtersOpenOnMobile = signal(false);
  protected readonly filtersOpen = computed(
    () => this.isDesktopViewport() || this.filtersOpenOnMobile(),
  );

  /** Strom pro `nz-tree-select` (shared/category-tree.ts) — stejný vzor jako product-form. */
  protected readonly categoryTree = computed(() =>
    buildCategoryTree(this.categories(), INTL_TAGS[this.language.lang()]),
  );
  protected readonly categoryDisplayWith = (node: NzTreeNode): string =>
    categoryBreadcrumb(node.key, this.categories());

  constructor() {
    const desktopQuery = window.matchMedia(DESKTOP_QUERY);
    const onDesktopQueryChange = (event: MediaQueryListEvent) =>
      this.isDesktopViewport.set(event.matches);
    desktopQuery.addEventListener('change', onDesktopQueryChange);
    inject(DestroyRef).onDestroy(() => {
      desktopQuery.removeEventListener('change', onDesktopQueryChange);
      this.lookupRequest?.unsubscribe();
    });

    // country jde vždy explicitně z CountryService (klient je autoritativní, docs/lokalizace.md)
    // — bez toho by appka spadla na app_user.country/Accept-Language na serveru, což by se
    // rozešlo s tím, co si uživatel zvolil v Nastavení (Čech žijící v Polsku).
    this.productService.searchFacets(this.countryService.country()).subscribe({
      // Filtry jsou volitelný doplněk hledání — chyba tady nesmí zablokovat samotné hledání.
      next: (facets) => this.facets.set(facets),
      error: () => {},
    });
    // Číselník kategorií jde přes Query.categories, ne přes SearchFacets — je to fixní
    // kurátorský strom, ne datově odvozený seznam jako obchody/města (a strom potřebuje
    // i rodiče bez zboží, aby šel poskládat).
    this.productService.categories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: () => {},
    });
  }

  search(): void {
    const q = this.query().trim();
    if (!q) {
      this.items.set([]);
      this.totalCount.set(0);
      this.hasSearched.set(false);
      return;
    }
    this.pageIndex.set(1);
    this.runSearch();
  }

  onFilterChange(): void {
    if (!this.query().trim()) return;
    this.pageIndex.set(1);
    this.runSearch();
  }

  onPageIndexChange(pageIndex: number): void {
    this.pageIndex.set(pageIndex);
    this.runSearch();
  }

  /** Naskenovaný kód jde rovnou do hledání (server čte číselný dotaz i jako GTIN). */
  onScanned(code: string): void {
    this.scanning.set(false);
    this.query.set(code);
    this.search();
  }

  private runSearch(): void {
    const q = this.query().trim();
    if (!q) return;

    this.hasSearched.set(true);
    this.loading.set(true);
    const searched = classifyCodeQuery(q);
    this.searchedCode.set(searched);
    this.codeLookup.set(null);
    this.lookupRequest?.unsubscribe();
    this.productService
      .searchProducts({
        query: q,
        storeId: this.storeId(),
        city: this.city(),
        categoryId: this.categoryId(),
        country: this.countryService.country(),
        sort: this.sort(),
        first: PAGE_SIZE,
        offset: (this.pageIndex() - 1) * PAGE_SIZE,
      })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.totalCount.set(result.totalCount);
          this.loading.set(false);
          // Kód z TOHOHLE hledání — a jen pokud je pořád aktuální (odpověď mohla přijít pozdě).
          if (
            result.totalCount === 0 &&
            searched.kind === 'ean' &&
            searched === this.searchedCode()
          ) {
            this.lookUpCode(searched.code);
          }
        },
        error: () => {
          this.items.set([]);
          this.totalCount.set(0);
          this.loading.set(false);
        },
      });
  }

  /**
   * EAN, který hledání nenašlo — hledání respektuje filtry, takže se zeptá ještě katalogu bez
   * nich a Open Food Facts. `EXISTING` tu znamená „je, jen ne v tomhle filtru" a nabídka
   * založení se neukáže.
   */
  private lookUpCode(code: string): void {
    this.lookupRequest?.unsubscribe();
    // Opožděná odpověď na předchozí kód nesmí přepsat stav aktuálního hledání.
    const isCurrent = () => {
      const searched = this.searchedCode();
      return searched.kind === 'ean' && searched.code === code;
    };
    this.lookupRequest = this.productService.lookupByCode(code).subscribe({
      next: (result) => {
        if (isCurrent()) this.codeLookup.set(result.status);
      },
      error: () => {
        if (isCurrent()) this.codeLookup.set(null);
      },
    });
  }

  /** Klik na summary v mobilním rozbalení — desktopu se netýká, tam je summary skrytá CSS,
   *  takže se toggle nikdy nevyvolá. */
  onFiltersToggle(event: Event): void {
    this.filtersOpenOnMobile.set((event.target as HTMLDetailsElement).open);
  }

  openProduct(item: ProductSearchItem): void {
    this.router.navigate(['/product', item.product.id]);
  }
}
