import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import type { LeafletSummary } from '../../models/catalog';
import { LeafletStatus } from '../../models/generated/enums';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import { LeafletService, LeafletUploadResponse } from '../../services/leaflet-service';
import { LEAFLET_STATUS_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { LeafletUpload } from './leaflet-upload';
import { LEAFLET_LIST_FILTERS, LeafletListFilter } from './leaflet-rules';
import { chainLabel } from '../../shared/store-label';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from './moderation-paging';

type ListState = 'loading' | 'ready' | 'error' | 'offline';

/** Barva štítku stavu — rozpoznaný čeká na moderátora, selhaný je chyba. */
export function leafletStatusColor(status: LeafletStatus): string {
  switch (status) {
    case LeafletStatus.Recognized:
      return 'blue';
    case LeafletStatus.Approved:
      return 'green';
    case LeafletStatus.Failed:
      return 'red';
    case LeafletStatus.Rejected:
      return 'default';
    default:
      return 'gold';
  }
}

/**
 * Záložka „Letáky" v moderaci (docs/letaky.md, „Moderace", krok 1) — seznam letáků podle
 * stavu (výchozí rozpoznané, čekající na kontrolu) a ruční nahrání. Letáky ze zdrojů stahuje
 * agent sám; ručně nahraný leták čeká ve frontě (`QUEUED`), než ho agent zpracuje. Kontrola
 * a schválení jsou na stránce detailu (`leaflet-detail-page`).
 */
@Component({
  selector: 'app-moderation-leaflets',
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
    NzSpinModule,
    NzTagModule,
    LeafletUpload,
  ],
  templateUrl: './moderation-leaflets.html',
  styleUrls: ['../../shared/screen-states.css', './moderation-leaflets.css'],
})
export class ModerationLeaflets {
  private readonly leafletService = inject(LeafletService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  protected readonly chainLabel = chainLabel;
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly filters = LEAFLET_LIST_FILTERS;
  protected readonly statusKeys = LEAFLET_STATUS_KEYS;
  protected readonly statusColor = leafletStatusColor;
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  protected readonly failed = LeafletStatus.Failed;

  protected readonly filter = signal<LeafletListFilter>(LeafletStatus.Recognized);
  protected readonly items = signal<LeafletSummary[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageIndex = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly state = signal<ListState>('loading');
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly uploadOpen = signal(false);
  protected readonly uploaded = signal<LeafletUploadResponse | null>(null);

  /** Řádek seznamu — popisek zdroje a platnosti se nepočítá v šabloně při každém cyklu. */
  protected readonly rows = computed(() =>
    this.items().map((leaflet) => ({
      leaflet,
      title: leaflet.title ?? leaflet.originalName ?? null,
      validity:
        leaflet.validFrom && leaflet.validTo
          ? `${this.format.date(leaflet.validFrom)} – ${this.format.date(leaflet.validTo)}`
          : null,
    })),
  );

  private loadSubscription: Subscription | null = null;

  constructor() {
    // Po návratu připojení se seznam načte sám — offline není chyba (docs/design.md).
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() !== 'ready') this.load();
    });
    inject(DestroyRef).onDestroy(() => this.loadSubscription?.unsubscribe());
    this.load();
  }

  /** `silent` = obnova po nahrání; nepřepne seznam na spinner ani chybu. */
  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    const pageSize = this.pageSize();
    const offset = (this.pageIndex() - 1) * pageSize;
    const filter = this.filter();
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.leafletService
      .list(filter === 'ALL' ? null : filter, pageSize, offset)
      .subscribe({
        next: (page) => {
          // Stránka za koncem (schválení a zamítnutí letáky z fronty ubírají) — na poslední.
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

  protected selectFilter(filter: LeafletListFilter): void {
    this.filter.set(filter);
    this.pageIndex.set(1);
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

  protected openUpload(): void {
    this.uploaded.set(null);
    this.uploadOpen.set(true);
  }

  protected onUploaded(result: LeafletUploadResponse): void {
    this.uploadOpen.set(false);
    this.uploaded.set(result);
    this.load(true);
  }

  protected openLeaflet(id: string): void {
    void this.router.navigate(['/moderation/leaflets', id]);
  }
}
