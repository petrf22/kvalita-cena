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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, Subscription, of, switchMap } from 'rxjs';
import { Viewer } from '../../models/auth';
import type { LeafletDetail, LeafletItem, RetailChain } from '../../models/catalog';
import { ErrorCode, LeafletItemStatus, LeafletStatus } from '../../models/generated/enums';
import { AuthService } from '../../services/auth-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { CountryService } from '../../services/country-service';
import { FormatService } from '../../services/format-service';
import { GraphQlAppError } from '../../services/graphql-service';
import { LanguageService } from '../../services/language-service';
import { LeafletService, LeafletSettings } from '../../services/leaflet-service';
import { ProductService } from '../../services/product-service';
import { StoreService } from '../../services/store-service';
import { ViewerService } from '../../services/viewer-service';
import { onAccountChange } from '../../shared/account-change';
import { CategoryOption } from '../../shared/category-tree';
import { LEAFLET_ITEM_STATUS_KEYS, LEAFLET_STATUS_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { leafletPriceText } from '../../shared/leaflet-price';
import { toIsoDate } from '../../shared/price-rows';
import { LeafletItemBusy, LeafletItemEditor } from './leaflet-item-editor';
import { LeafletPageImages } from './leaflet-page-images';
import { LeafletPageViewer } from './leaflet-page-viewer';
import {
  LEAFLET_ITEM_FILTERS,
  LEAFLET_REASON_MAX,
  LEAFLET_TITLE_MAX,
  LeafletHeaderDraft,
  LeafletItemDraft,
  LeafletItemFilter,
  buildHeaderInput,
  buildLeafletItemInput,
  bulkApprovableIds,
  canRejectLeaflet,
  canRequeueLeaflet,
  confidenceLevel,
  draftFromItem,
  emptyItemDraft,
  failedItemSeq,
  headerDraftFromLeaflet,
  headerValidityReversed,
  isDraftDirty,
  isHeaderDirty,
  isLeafletEditable,
  isLeafletWaiting,
  isoDateCache,
  itemCounts,
  leafletApproveProblems,
} from './leaflet-rules';

type PageState = 'loading' | 'ready' | 'error' | 'offline' | 'notFound' | 'forbidden';
type LeafletBusy = 'header' | 'approve' | 'reject' | 'requeue' | 'bulk' | 'refresh';

/** Id konceptu ručně přidávané položky (ještě nemá id ze serveru). */
const NEW_ITEM = 'new';
/** Kurátorský číselník řetězců je malý — server stejně ořízne na 50 (`ChainCatalogService`). */
const CHAIN_LIMIT = 50;
const CHAIN_SEARCH_DEBOUNCE_MS = 300;

/**
 * Detail akčního letáku v moderaci (`/moderation/leaflets/:id`, docs/letaky.md, „Moderace"):
 * vlevo stránky letáku s výřezem vybrané položky, vpravo hlavička (řetězec, titulek, platnost)
 * a položky. Model nic nezveřejňuje — zboží a akce vzniknou až „Schválit leták"
 * (`LeafletApprovalService`); do cen z regálu ani grafu se akce nikdy nepromítnou.
 *
 * Rozpracované úpravy položek drží stránka (`drafts`), ať přežijí přepnutí na jinou položku;
 * schválit leták jde, až jsou uložené. Server je autoritativní — klientská kontrola jen
 * vysvětluje dopředu, co by odmítl.
 */
@Component({
  selector: 'app-leaflet-detail-page',
  imports: [
    FormsModule,
    RouterLink,
    TranslocoDirective,
    TranslocoPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    LeafletItemEditor,
    LeafletPageViewer,
  ],
  providers: [provideTranslocoScope('moderation'), LeafletPageImages],
  templateUrl: './leaflet-detail-page.html',
  styleUrls: [
    '../../shared/screen-states.css',
    './leaflet-common.css',
    './leaflet-detail-page.css',
  ],
})
export class LeafletDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly leafletService = inject(LeafletService);
  private readonly pageImages = inject(LeafletPageImages);
  private readonly productService = inject(ProductService);
  private readonly storeService = inject(StoreService);
  private readonly countryService = inject(CountryService);
  private readonly viewerService = inject(ViewerService);
  private readonly transloco = inject(TranslocoService);
  protected readonly auth = inject(AuthService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);
  private readonly language = inject(LanguageService);

  protected readonly statusKeys = LEAFLET_STATUS_KEYS;
  protected readonly itemStatusKeys = LEAFLET_ITEM_STATUS_KEYS;
  protected readonly itemFilters = LEAFLET_ITEM_FILTERS;
  protected readonly titleMax = LEAFLET_TITLE_MAX;
  protected readonly reasonMax = LEAFLET_REASON_MAX;
  protected readonly newItemId = NEW_ITEM;
  protected readonly toDate = isoDateCache();
  protected readonly pendingStatus = LeafletItemStatus.Pending;
  protected readonly approvedStatus = LeafletItemStatus.Approved;

  protected readonly viewer = signal<Viewer | null>(null);
  protected readonly state = signal<PageState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly leaflet = signal<LeafletDetail | null>(null);
  protected readonly settings = signal<LeafletSettings | null>(null);
  protected readonly categories = signal<CategoryOption[]>([]);

  protected readonly pageNo = signal(1);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly itemFilter = signal<LeafletItemFilter>('ALL');
  protected readonly onlyCurrentPage = signal(false);

  protected readonly drafts = signal<Record<string, LeafletItemDraft>>({});
  protected readonly newDraft = signal<LeafletItemDraft | null>(null);
  protected readonly headerDraft = signal<LeafletHeaderDraft | null>(null);

  protected readonly itemBusy = signal<{ id: string; action: LeafletItemBusy } | null>(null);
  protected readonly itemErrors = signal<Record<string, string>>({});
  protected readonly busy = signal<LeafletBusy | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly actionMessage = signal<string | null>(null);
  /** Položka, kterou odmítlo schválení letáku — detail na ni nabídne skočit. */
  protected readonly failedSeq = signal<number | null>(null);
  /** Akce stažené v téhle relaci — API stav oznámení u položky nevrací. */
  protected readonly withdrawnIds = signal<ReadonlySet<string>>(new Set());

  protected readonly rejectOpen = signal(false);
  protected readonly rejectReason = signal('');
  protected readonly withdrawItem = signal<LeafletItem | null>(null);
  protected readonly withdrawReason = signal('');
  protected readonly withdrawError = signal<string | null>(null);

  private readonly chainResults = signal<RetailChain[]>([]);
  protected readonly chainSearching = signal(false);
  protected readonly chainsFailed = signal(false);
  private chainTimer?: ReturnType<typeof setTimeout>;
  private chainSubscription: Subscription | null = null;
  private loadSubscription: Subscription | null = null;

  protected readonly editable = computed(() => {
    const leaflet = this.leaflet();
    return !!leaflet && isLeafletEditable(leaflet.status);
  });
  protected readonly published = computed(() => this.leaflet()?.status === LeafletStatus.Approved);
  protected readonly waiting = computed(() => {
    const leaflet = this.leaflet();
    return !!leaflet && isLeafletWaiting(leaflet.status);
  });
  protected readonly canReject = computed(() => {
    const leaflet = this.leaflet();
    return !!leaflet && canRejectLeaflet(leaflet.status);
  });
  protected readonly canRequeue = computed(() => {
    const leaflet = this.leaflet();
    return !!leaflet && canRequeueLeaflet(leaflet.status);
  });

  protected readonly items = computed(() => this.leaflet()?.items ?? []);
  protected readonly counts = computed(() => itemCounts(this.items()));

  protected readonly dirtyIds = computed(() => {
    const drafts = this.drafts();
    const ids = new Set<string>();
    for (const item of this.items()) {
      const draft = drafts[item.id];
      if (draft && isDraftDirty(draft, item)) ids.add(item.id);
    }
    return ids;
  });

  protected readonly headerDirty = computed(() => {
    const draft = this.headerDraft();
    const leaflet = this.leaflet();
    return !!draft && !!leaflet && isHeaderDirty(draft, leaflet);
  });
  protected readonly headerReversed = computed(() => {
    const draft = this.headerDraft();
    return !!draft && headerValidityReversed(draft);
  });

  protected readonly bulkIds = computed(() => {
    const settings = this.settings();
    if (!settings || !this.editable()) return [];
    return bulkApprovableIds(this.items(), settings.bulkApproveMinConfidence, this.dirtyIds());
  });

  protected readonly approveProblems = computed(() => {
    const leaflet = this.leaflet();
    if (!leaflet) return [];
    return leafletApproveProblems(
      leaflet,
      toIsoDate(new Date()),
      this.headerDirty(),
      // Rozpracovaná ruční položka je neuložená změna — schválení by ji zahodilo a schválený
      // leták už upravit nejde.
      this.dirtyIds().size + (this.newDraft() ? 1 : 0),
    );
  });

  /** Řádky seznamu položek podle filtru — lehké, editor se vykreslí jen u vybrané. */
  protected readonly rows = computed(() => {
    // Jazyk jako závislost — text ceny skládá překlad a formát podle jazyka appky.
    this.language.lang();
    const filter = this.itemFilter();
    const pageNo = this.pageNo();
    const onlyPage = this.onlyCurrentPage();
    const dirty = this.dirtyIds();
    const currency = this.leaflet()?.currency ?? 'CZK';
    const threshold = this.settings()?.bulkApproveMinConfidence ?? null;
    return this.items()
      .filter((item) => filter === 'ALL' || item.status === filter)
      .filter((item) => !onlyPage || item.pageNo === pageNo)
      .map((item) => {
        const draft = this.draftFor(item);
        return {
          item,
          dirty: dirty.has(item.id),
          title: draft.name.trim() || item.rawText || null,
          price: this.priceText(draft, currency),
          product: draft.product ? 'product' : draft.createProduct ? 'new' : 'none',
          confidence:
            item.confidence != null && threshold != null
              ? {
                  percent: Math.round(item.confidence * 100),
                  level: confidenceLevel(item.confidence, threshold),
                }
              : null,
        };
      });
  });

  protected readonly selectedItem = computed(() => {
    const id = this.selectedId();
    return id ? (this.items().find((item) => item.id === id) ?? null) : null;
  });
  protected readonly selectedDraft = computed(() => {
    const item = this.selectedItem();
    if (item) return this.draftFor(item);
    return this.selectedId() === NEW_ITEM ? this.newDraft() : null;
  });

  /** Nabídka řetězců — výsledek hledání a k tomu vybraný řetězec, ať ho select umí pojmenovat. */
  protected readonly chainOptions = computed(() => {
    const byId = new Map<string, { id: string; name: string }>();
    const current = this.headerDraft()?.chain;
    if (current) byId.set(current.id, current);
    for (const chain of this.chainResults()) byId.set(chain.id, chain);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(() => this.init());
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() === 'offline') this.init();
    });
    onAccountChange(() => this.init());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.chainTimer);
      this.chainSubscription?.unsubscribe();
      this.loadSubscription?.unsubscribe();
    });
  }

  private get leafletId(): string | null {
    return this.route.snapshot.paramMap.get('id');
  }

  /** Role se ptá serveru (`me`, sám si obnoví prošlý token), teprve pak leták. */
  protected init(): void {
    const id = this.leafletId;
    if (!id || !this.auth.isLoggedIn()) {
      // Odhlášení (i v jiné záložce) — soukromá pracovní data letáku v paměti nenechávat.
      this.loadSubscription?.unsubscribe();
      this.leaflet.set(null);
      this.drafts.set({});
      this.newDraft.set(null);
      this.state.set('loading');
      return;
    }
    this.state.set('loading');
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.viewerService
      .me()
      .pipe(
        switchMap((viewer) => {
          this.viewer.set(viewer);
          if (!viewer?.moderator) return of(null);
          return this.leafletService.detail(id);
        }),
      )
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.state.set('forbidden');
            return;
          }
          this.setLeaflet(detail, true);
          this.state.set('ready');
          this.loadExtras();
        },
        error: (err: unknown) => this.loadFailed(err),
      });
  }

  private loadFailed(err: unknown): void {
    if (isNetworkError(err)) {
      this.state.set('offline');
      return;
    }
    if (err instanceof GraphQlAppError) {
      if (err.code === ErrorCode.LeafletNotFound) {
        this.state.set('notFound');
        return;
      }
      if (err.code === ErrorCode.ModerationRequiresRole) {
        this.state.set('forbidden');
        return;
      }
    }
    this.errorMessage.set(translateError(err, this.transloco));
    this.state.set('error');
  }

  /** Nastavení (práh hromadného schválení) a kategorie — jen pomáhají, chyba stránku neblokuje. */
  private loadExtras(): void {
    if (!this.settings()) {
      this.leafletService.settings().subscribe({
        next: (settings) => this.settings.set(settings),
        error: () => this.settings.set(null),
      });
    }
    if (this.editable() && this.categories().length === 0) {
      this.productService.categories().subscribe({
        next: (categories) => this.categories.set(categories),
        error: () => this.categories.set([]),
      });
    }
    if (this.editable() && this.chainResults().length === 0) this.searchChains('');
  }

  /** Obnova po návratu agenta (leták ve frontě) — bez spinneru přes celou stránku. */
  protected refresh(): void {
    const id = this.leafletId;
    if (!id || this.busy()) return;
    this.busy.set('refresh');
    this.actionError.set(null);
    this.leafletService.detail(id).subscribe({
      next: (detail) => {
        this.busy.set(null);
        this.setLeaflet(detail, false);
        this.loadExtras();
      },
      error: (err: unknown) => this.actionFailed(err),
    });
  }

  /**
   * Nový stav letáku ze serveru. Koncept hlavičky se přepíše, jen když ho moderátor nemění
   * (nebo `resetHeader`); koncepty položek bez změn proti serveru se zahodí.
   */
  private setLeaflet(detail: LeafletDetail, resetHeader: boolean): void {
    const keepHeader = !resetHeader && this.headerDirty();
    this.leaflet.set(detail);
    this.pageImages.retainOnly(
      new Set(detail.pages.map((page) => page.url).filter((url): url is string => url != null)),
    );
    if (!keepHeader) this.headerDraft.set(headerDraftFromLeaflet(detail));
    this.pruneDrafts();
    if (!isLeafletEditable(detail.status)) this.newDraft.set(null);
    if (!detail.pages.some((page) => page.pageNo === this.pageNo())) {
      this.pageNo.set(detail.pages[0]?.pageNo ?? 1);
    }
    const selected = this.selectedId();
    if (selected && selected !== NEW_ITEM && !detail.items.some((item) => item.id === selected)) {
      this.selectedId.set(null);
    }
    if (selected === NEW_ITEM && !this.newDraft()) this.selectedId.set(null);
  }

  private pruneDrafts(): void {
    const items = new Map(this.items().map((item) => [item.id, item]));
    this.drafts.update((drafts) => {
      const next: Record<string, LeafletItemDraft> = {};
      for (const [id, draft] of Object.entries(drafts)) {
        const item = items.get(id);
        if (item && isLeafletEditable(this.leaflet()!.status) && isDraftDirty(draft, item)) {
          next[id] = draft;
        }
      }
      return next;
    });
  }

  private replaceItems(updated: readonly LeafletItem[]): void {
    const byId = new Map(updated.map((item) => [item.id, item]));
    this.leaflet.update((leaflet) =>
      leaflet
        ? { ...leaflet, items: leaflet.items.map((item) => byId.get(item.id) ?? item) }
        : leaflet,
    );
    this.pruneDrafts();
  }

  protected draftFor(item: LeafletItem): LeafletItemDraft {
    return this.drafts()[item.id] ?? draftFromItem(item);
  }

  private priceText(draft: LeafletItemDraft, currency: string): string | null {
    return leafletPriceText(
      draft,
      currency,
      (amount, code) => this.format.money(amount, code),
      (qty, total) => this.transloco.translate('moderation.leaflets.multibuyPrice', { qty, total }),
    );
  }

  // --- výběr položky a stránky

  /** Klik na položku vpravo přepne stránku vlevo a zvýrazní výřez; druhý klik ji zavře. */
  protected toggleItem(item: LeafletItem): void {
    if (this.selectedId() === item.id) {
      this.selectedId.set(null);
      return;
    }
    this.selectItem(item.id);
  }

  protected selectItem(id: string): void {
    const item = this.items().find((candidate) => candidate.id === id);
    if (!item) return;
    this.selectedId.set(id);
    if (item.pageNo !== this.pageNo()) this.pageNo.set(item.pageNo);
  }

  /** Klik na obdélník ve stránce — vybrat položku a ukázat její řádek v seznamu. */
  protected onViewerSelect(id: string): void {
    this.selectItem(id);
    const item = this.items().find((candidate) => candidate.id === id);
    if (item && !this.rows().some((row) => row.item.id === id)) {
      this.itemFilter.set('ALL');
    }
    requestAnimationFrame(() =>
      document.getElementById(`leaflet-item-${id}`)?.scrollIntoView({ block: 'nearest' }),
    );
  }

  protected selectSeq(seq: number): void {
    const item = this.items().find((candidate) => candidate.seq === seq);
    if (item) this.onViewerSelect(item.id);
  }

  // --- koncepty a ukládání položek

  protected onDraftChange(draft: LeafletItemDraft): void {
    const id = this.selectedId();
    if (!id) return;
    if (id === NEW_ITEM) {
      this.newDraft.set(draft);
      return;
    }
    this.drafts.update((drafts) => ({ ...drafts, [id]: draft }));
  }

  protected discardDraft(): void {
    const id = this.selectedId();
    if (!id) return;
    if (id === NEW_ITEM) {
      this.newDraft.set(null);
      this.selectedId.set(null);
      return;
    }
    this.drafts.update((drafts) => {
      const { [id]: _removed, ...rest } = drafts;
      return rest;
    });
    this.setItemError(id, null);
  }

  /** Nová položka — rozpracovaný koncept se nepřepíše, moderátor se k němu vrátí. */
  protected startNewItem(): void {
    if (!this.newDraft()) this.newDraft.set(emptyItemDraft());
    this.selectedId.set(NEW_ITEM);
    this.setItemError(NEW_ITEM, null);
  }

  protected saveSelected(): void {
    const id = this.selectedId();
    if (id === NEW_ITEM) {
      this.saveNewItem();
      return;
    }
    const item = this.selectedItem();
    if (!item) return;
    this.runItem(item.id, 'save', this.saveItem$(item), (updated) => {
      this.replaceItems(updated);
    });
  }

  /** Uložení položky — vrací nový stav ze serveru, koncept se po něm zahodí jako nezměněný. */
  private saveItem$(item: LeafletItem): Observable<LeafletItem[]> {
    const draft = this.drafts()[item.id];
    if (!draft || !isDraftDirty(draft, item)) return of([item]);
    const input = buildLeafletItemInput(draft, { pageNo: item.pageNo, bbox: item.bbox });
    return this.leafletService.updateItem(item.id, input).pipe(switchMap((saved) => of([saved])));
  }

  private saveNewItem(): void {
    const leaflet = this.leaflet();
    const draft = this.newDraft();
    if (!leaflet || !draft) return;
    const input = buildLeafletItemInput(draft, { pageNo: this.pageNo(), bbox: null });
    this.runItem(
      NEW_ITEM,
      'save',
      this.leafletService.addItem(leaflet.id, input).pipe(switchMap((saved) => of([saved]))),
      ([saved]) => {
        this.leaflet.update((current) =>
          current
            ? {
                ...current,
                items: [...current.items, saved].sort(
                  (a, b) => a.pageNo - b.pageNo || a.seq - b.seq,
                ),
              }
            : current,
        );
        this.newDraft.set(null);
        this.selectItem(saved.id);
      },
    );
  }

  /**
   * Schválit / přeskočit / vrátit. Schválení položky s neuloženými změnami ji nejdřív uloží —
   * jinak by se schválila stará verze. Po rozhodnutí se vybere další nerozhodnutá položka.
   */
  protected setSelectedStatus(status: LeafletItemStatus): void {
    const item = this.selectedItem();
    if (!item) return;
    const action: LeafletItemBusy =
      status === LeafletItemStatus.Approved
        ? 'approve'
        : status === LeafletItemStatus.Skipped
          ? 'skip'
          : 'reset';
    const save$ = status === LeafletItemStatus.Approved ? this.saveItem$(item) : of([item]);
    this.runItem(
      item.id,
      action,
      save$.pipe(
        switchMap((saved) => {
          this.replaceItems(saved);
          return this.leafletService.setItemsStatus([item.id], status);
        }),
      ),
      (updated) => {
        this.replaceItems(updated);
        if (status !== LeafletItemStatus.Pending) this.selectNextPending(item);
      },
    );
  }

  private selectNextPending(after: LeafletItem): void {
    const rows = this.rows().map((row) => row.item);
    const start = rows.findIndex((item) => item.id === after.id);
    const ordered = [...rows.slice(start + 1), ...rows.slice(0, Math.max(0, start))];
    const next = ordered.find((item) => item.status === LeafletItemStatus.Pending);
    if (next) this.selectItem(next.id);
    else this.selectedId.set(null);
  }

  private runItem(
    id: string,
    action: LeafletItemBusy,
    request$: Observable<LeafletItem[]>,
    done: (items: LeafletItem[]) => void,
  ): void {
    if (this.itemBusy()) return;
    this.itemBusy.set({ id, action });
    this.setItemError(id, null);
    request$.subscribe({
      next: (items) => {
        this.itemBusy.set(null);
        done(items);
      },
      error: (err: unknown) => {
        this.itemBusy.set(null);
        this.setItemError(
          id,
          isNetworkError(err)
            ? this.transloco.translate('moderation.leaflets.actionOffline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  private setItemError(id: string, message: string | null): void {
    this.itemErrors.update((errors) => {
      const { [id]: _previous, ...rest } = errors;
      return message ? { ...rest, [id]: message } : rest;
    });
  }

  protected bulkApprove(): void {
    const ids = this.bulkIds();
    if (ids.length === 0) return;
    this.runLeaflet(
      'bulk',
      this.leafletService.setItemsStatus(ids, LeafletItemStatus.Approved),
      (items) => {
        this.replaceItems(items);
        this.actionMessage.set(
          this.transloco.translate('moderation.leaflets.bulkDone', { count: items.length }),
        );
      },
    );
  }

  // --- hlavička

  protected patchHeader(changes: Partial<LeafletHeaderDraft>): void {
    this.headerDraft.update((draft) => (draft ? { ...draft, ...changes } : draft));
  }

  protected setHeaderChain(chainId: string | null): void {
    const chain = chainId ? (this.chainOptions().find((c) => c.id === chainId) ?? null) : null;
    this.patchHeader({ chain });
  }

  protected onHeaderDate(field: 'validFrom' | 'validTo', date: Date | null): void {
    this.patchHeader({ [field]: date ? toIsoDate(date) : null });
  }

  protected resetHeader(): void {
    const leaflet = this.leaflet();
    if (leaflet) this.headerDraft.set(headerDraftFromLeaflet(leaflet));
  }

  /** Změna řetězce dohledá kandidáty nerozhodnutých položek znovu (rozsah bezkódového zboží). */
  protected saveHeader(): void {
    const leaflet = this.leaflet();
    const draft = this.headerDraft();
    if (!leaflet || !draft || this.headerReversed()) return;
    this.runLeaflet(
      'header',
      this.leafletService.updateHeader(leaflet.id, buildHeaderInput(draft)),
      (detail) => {
        this.setLeaflet(detail, true);
        this.actionMessage.set(this.transloco.translate('moderation.leaflets.headerSaved'));
      },
    );
  }

  protected onChainSearch(query: string): void {
    clearTimeout(this.chainTimer);
    this.chainTimer = setTimeout(() => this.searchChains(query), CHAIN_SEARCH_DEBOUNCE_MS);
  }

  private searchChains(query: string): void {
    this.chainSubscription?.unsubscribe();
    this.chainSearching.set(true);
    this.chainsFailed.set(false);
    this.chainSubscription = this.storeService
      .chains(query.trim() || null, this.countryService.country(), CHAIN_LIMIT)
      .subscribe({
        next: (chains) => {
          this.chainResults.set(chains);
          this.chainSearching.set(false);
        },
        // Nabídka jen pomáhá — vybraný řetězec zůstává vidět i bez ní.
        error: () => {
          this.chainsFailed.set(true);
          this.chainSearching.set(false);
        },
      });
  }

  // --- schválení, zamítnutí, nové rozpoznání

  protected approveLeaflet(): void {
    const leaflet = this.leaflet();
    if (!leaflet || this.approveProblems().length > 0) return;
    this.runLeaflet('approve', this.leafletService.approve(leaflet.id), (detail) => {
      this.setLeaflet(detail, true);
      this.selectedId.set(null);
      this.actionMessage.set(this.transloco.translate('moderation.leaflets.approved'));
    });
  }

  protected openReject(): void {
    this.rejectReason.set('');
    this.actionError.set(null);
    this.rejectOpen.set(true);
  }

  protected confirmReject(): void {
    const leaflet = this.leaflet();
    const reason = this.rejectReason().trim();
    if (!leaflet || !reason) return;
    this.runLeaflet('reject', this.leafletService.reject(leaflet.id, reason), (detail) => {
      this.rejectOpen.set(false);
      this.setLeaflet(detail, true);
      this.selectedId.set(null);
      this.actionMessage.set(this.transloco.translate('moderation.leaflets.rejected'));
    });
  }

  protected requeue(): void {
    const leaflet = this.leaflet();
    if (!leaflet) return;
    this.runLeaflet('requeue', this.leafletService.requeue(leaflet.id), (detail) => {
      this.drafts.set({});
      this.newDraft.set(null);
      this.selectedId.set(null);
      this.setLeaflet(detail, true);
      this.actionMessage.set(this.transloco.translate('moderation.leaflets.requeued'));
    });
  }

  private runLeaflet<T>(
    busy: LeafletBusy,
    request$: Observable<T>,
    done: (result: T) => void,
  ): void {
    if (this.busy()) return;
    this.busy.set(busy);
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.failedSeq.set(null);
    request$.subscribe({
      next: (result) => {
        this.busy.set(null);
        done(result);
      },
      error: (err: unknown) => this.actionFailed(err),
    });
  }

  private actionFailed(err: unknown): void {
    this.busy.set(null);
    this.failedSeq.set(failedItemSeq(err));
    this.actionError.set(
      isNetworkError(err)
        ? this.transloco.translate('moderation.leaflets.actionOffline')
        : translateError(err, this.transloco),
    );
  }

  // --- stažení zveřejněné akce

  protected openWithdraw(item: LeafletItem): void {
    this.withdrawReason.set('');
    this.withdrawError.set(null);
    this.withdrawItem.set(item);
  }

  protected confirmWithdraw(): void {
    const item = this.withdrawItem();
    const reason = this.withdrawReason().trim();
    if (!item?.announcementId || !reason || this.itemBusy()) return;
    const announcementId = item.announcementId;
    this.itemBusy.set({ id: item.id, action: 'withdraw' });
    this.withdrawError.set(null);
    this.leafletService.withdrawAnnouncement(announcementId, reason).subscribe({
      next: () => {
        this.itemBusy.set(null);
        this.withdrawnIds.update((ids) => new Set([...ids, announcementId]));
        this.withdrawItem.set(null);
        this.actionMessage.set(this.transloco.translate('moderation.leaflets.withdrawDone'));
      },
      error: (err: unknown) => {
        this.itemBusy.set(null);
        this.withdrawError.set(
          isNetworkError(err)
            ? this.transloco.translate('moderation.leaflets.actionOffline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  protected isWithdrawn(item: LeafletItem): boolean {
    return !!item.announcementId && this.withdrawnIds().has(item.announcementId);
  }

  protected pageFor(item: LeafletItem | null) {
    const pageNo = item?.pageNo ?? this.pageNo();
    return this.leaflet()?.pages.find((page) => page.pageNo === pageNo) ?? null;
  }

  protected loginRedirect(): void {
    void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
  }
}
