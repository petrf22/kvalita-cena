import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, Subscription } from 'rxjs';
import {
  FeedbackRatingValue,
  FeedbackThreadStatus,
  FeedbackThreadType,
} from '../../models/generated/enums';
import {
  AdminFeedbackService,
  AdminFeedbackThreadPage,
  FeedbackRatingPage,
} from '../../services/admin-feedback-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FormatService } from '../../services/format-service';
import {
  CLIENT_KIND_KEYS,
  FEEDBACK_THREAD_STATUS_KEYS,
  FEEDBACK_THREAD_TYPE_KEYS,
} from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { RelativeDatePipe } from '../../shared/relative-date.pipe';
import { feedbackStatusColor } from '../feedback/feedback-display';

const PAGE_SIZE = 20;

type SectionState = 'loading' | 'ready' | 'error' | 'offline';

/** Stav jedné záložky se stránkováním — vlákna i hodnocení mají stejné čtyři stavy. */
class Section<T> {
  readonly state = signal<SectionState>('loading');
  readonly error = signal<string | null>(null);
  readonly page = signal<T | null>(null);
  readonly pageIndex = signal(1);
  private subscription: Subscription | null = null;

  constructor(
    private readonly fetch: (first: number, offset: number) => Observable<T>,
    private readonly transloco: TranslocoService,
  ) {}

  load(): void {
    this.state.set('loading');
    this.subscription?.unsubscribe();
    this.subscription = this.fetch(PAGE_SIZE, (this.pageIndex() - 1) * PAGE_SIZE).subscribe({
      next: (page) => {
        this.page.set(page);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        if (isNetworkError(err)) {
          this.state.set('offline');
          return;
        }
        this.error.set(translateError(err, this.transloco));
        this.state.set('error');
      },
    });
  }

  dispose(): void {
    this.subscription?.unsubscribe();
  }
}

const TYPES = Object.values(FeedbackThreadType);
const STATUSES = Object.values(FeedbackThreadStatus);

/**
 * Administrace zpětné vazby (`/admin/feedback`, jen správce — `adminGuard`). Fronta vláken
 * seřazená serverem podle poslední aktivity, filtr typu a stavu v URL (návrat z detailu ho
 * zachová) a druhá záložka s anonymními hodnoceními 👍/👎 z nenápadné výzvy. Autor je vidět
 * jen pseudonymem „Uživatel #a3f9c2" (docs/soukromi.md, „Zpětná vazba").
 */
@Component({
  selector: 'app-admin-feedback-page',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzIconModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    TranslocoDirective,
    TranslocoPipe,
    RelativeDatePipe,
  ],
  providers: [provideTranslocoScope('admin-feedback')],
  templateUrl: './admin-feedback-page.html',
  styleUrls: ['../../shared/screen-states.css', './admin-feedback-page.css'],
})
export class AdminFeedbackPage {
  private readonly adminFeedback = inject(AdminFeedbackService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly typeOptions = TYPES;
  protected readonly statusOptions = STATUSES;
  protected readonly typeKeys = FEEDBACK_THREAD_TYPE_KEYS;
  protected readonly statusKeys = FEEDBACK_THREAD_STATUS_KEYS;
  protected readonly clientKindKeys = CLIENT_KIND_KEYS;
  protected readonly statusColor = feedbackStatusColor;
  protected readonly Up = FeedbackRatingValue.Up;

  protected readonly typeFilter = signal<FeedbackThreadType | null>(null);
  protected readonly statusFilter = signal<FeedbackThreadStatus | null>(null);
  protected readonly selectedTab = signal(0);

  protected readonly threads = new Section<AdminFeedbackThreadPage>(
    (first, offset) =>
      this.adminFeedback.threads(this.typeFilter(), this.statusFilter(), first, offset),
    this.transloco,
  );
  protected readonly ratings = new Section<FeedbackRatingPage>(
    (first, offset) => this.adminFeedback.ratings(first, offset),
    this.transloco,
  );

  constructor() {
    // Filtr i stránka žijí v URL — první hodnota přijde hned a seznam poprvé načte.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => this.applyParams(params));
    this.ratings.load();
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.threads.state() !== 'ready') this.threads.load();
      if (this.ratings.state() !== 'ready') this.ratings.load();
    });
    inject(DestroyRef).onDestroy(() => {
      this.threads.dispose();
      this.ratings.dispose();
    });
  }

  protected setTypeFilter(type: FeedbackThreadType | null): void {
    this.navigate({ type, status: this.statusFilter(), page: 1 });
  }

  protected setStatusFilter(status: FeedbackThreadStatus | null): void {
    this.navigate({ type: this.typeFilter(), status, page: 1 });
  }

  protected clearFilters(): void {
    this.navigate({ type: null, status: null, page: 1 });
  }

  protected onThreadsPage(page: number): void {
    this.navigate({ type: this.typeFilter(), status: this.statusFilter(), page });
  }

  protected onRatingsPage(page: number): void {
    this.ratings.pageIndex.set(page);
    this.ratings.load();
  }

  private applyParams(params: ParamMap): void {
    const type = params.get('type');
    const status = params.get('status');
    const page = Number(params.get('page'));
    this.typeFilter.set(
      TYPES.includes(type as FeedbackThreadType) ? (type as FeedbackThreadType) : null,
    );
    this.statusFilter.set(
      STATUSES.includes(status as FeedbackThreadStatus) ? (status as FeedbackThreadStatus) : null,
    );
    this.threads.pageIndex.set(Number.isInteger(page) && page > 0 ? page : 1);
    this.threads.load();
  }

  private navigate(filter: {
    type: FeedbackThreadType | null;
    status: FeedbackThreadStatus | null;
    page: number;
  }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        type: filter.type,
        status: filter.status,
        page: filter.page > 1 ? filter.page : null,
      },
      // Přepínání filtru nezakládá historii — „Zpět" vede pryč z administrace.
      replaceUrl: true,
    });
  }
}
