import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  TranslocoDirective,
  TranslocoPipe,
  TranslocoService,
  provideTranslocoScope,
} from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import { ErrorCode } from '../../models/generated/enums';
import { AuthService } from '../../services/auth-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import {
  FeedbackService,
  FeedbackThreadDetail,
  FeedbackThreadSummary,
} from '../../services/feedback-service';
import { FeedbackPromptService } from '../../services/feedback-prompt-service';
import { FEEDBACK_THREAD_STATUS_KEYS, FEEDBACK_THREAD_TYPE_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { GraphQlAppError } from '../../services/graphql-service';
import { RelativeDatePipe } from '../../shared/relative-date.pipe';
import { FeedbackCompose } from './feedback-compose';
import { FEEDBACK_CREATED_STATE, feedbackStatusColor } from './feedback-display';

const PAGE_SIZE = 20;

type ListState = 'loading' | 'ready' | 'error' | 'offline';

/**
 * Zpětná vazba (`/feedback`) — vlastní soukromá vlákna se správcem a formulář nového
 * (docs/soukromi.md, „Zpětná vazba"). Jen pro přihlášené: nepřihlášený dostane vysvětlení,
 * odkaz na přihlášení a na veřejné GitHub Issues (pro technicky zdatné, bez účtu v appce).
 * Detail vlákna je podstránka `/feedback/:id` (`feedback-thread-page.ts`).
 *
 * `canWrite: false` = správce uživateli funkci zablokoval — stránka to řekne neutrálně, bez
 * důvodu, a formulář nenabídne. Prošlý token tady prázdný seznam nezpůsobí: `myFeedbackThreads`
 * anonymovi vrací chybu `FEEDBACK_REQUIRES_LOGIN`, ne prázdnou stránku, a ta vede na přihlášení.
 */
@Component({
  selector: 'app-feedback-page',
  imports: [
    RouterLink,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzIconModule,
    NzPaginationModule,
    NzSpinModule,
    NzTagModule,
    TranslocoDirective,
    TranslocoPipe,
    RelativeDatePipe,
    FeedbackCompose,
  ],
  providers: [provideTranslocoScope('feedback')],
  templateUrl: './feedback-page.html',
  styleUrls: ['../../shared/screen-states.css', './feedback-page.css'],
})
export class FeedbackPage {
  protected readonly auth = inject(AuthService);
  protected readonly feedbackService = inject(FeedbackService);
  protected readonly connectivity = inject(ConnectivityService);
  private readonly feedbackPrompt = inject(FeedbackPromptService);
  private readonly transloco = inject(TranslocoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly typeKeys = FEEDBACK_THREAD_TYPE_KEYS;
  protected readonly statusKeys = FEEDBACK_THREAD_STATUS_KEYS;
  protected readonly statusColor = feedbackStatusColor;

  protected readonly state = signal<ListState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<FeedbackThreadSummary[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageIndex = signal(1);
  protected readonly canWrite = signal(true);
  protected readonly composing = signal(false);

  private loadSubscription: Subscription | null = null;

  constructor() {
    this.feedbackService.ensureSettings();
    // Odkaz z nenápadné výzvy („Napsat připomínku") otevře rovnou formulář. Parametr se z URL
    // hned smaže, ať obnovení stránky formulář neotevírá znovu.
    if (this.route.snapshot.queryParamMap.get('new')) {
      this.composing.set(true);
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { new: null },
        replaceUrl: true,
      });
    }
    // Přihlášení (i přepnutí účtu) seznam načte znovu; odhlášení ho zahodí. Při změně účtu
    // zmizí i seznam a rozepsaný formulář předchozího účtu (jiná záložka, zánik session).
    let previousAccount: string | null | undefined;
    effect(() => {
      const account = this.auth.accountUid();
      untracked(() => {
        const changed = previousAccount !== undefined && account !== previousAccount;
        previousAccount = account;
        if (changed) {
          this.loadSubscription?.unsubscribe();
          this.items.set([]);
          this.totalCount.set(0);
          this.pageIndex.set(1);
          this.canWrite.set(true);
          this.composing.set(false);
        }
        if (account === null) {
          this.loadSubscription?.unsubscribe();
          this.items.set([]);
          return;
        }
        this.load();
      });
    });
    // Po návratu sítě obnovit i už načtený seznam (nová odpověď správce, změna blokace) —
    // potichu, bez stavu načítání, ať rozepsaný formulář zůstane.
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (!this.auth.isLoggedIn()) return;
      this.load(this.state() === 'ready');
    });
    inject(DestroyRef).onDestroy(() => this.loadSubscription?.unsubscribe());
  }

  /** `silent` = obnova už zobrazeného seznamu: bez stavu načítání, výpadek sítě ho nechá být. */
  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    this.loadSubscription?.unsubscribe();
    const offset = (this.pageIndex() - 1) * PAGE_SIZE;
    this.loadSubscription = this.feedbackService.myThreads(PAGE_SIZE, offset).subscribe({
      next: (page) => {
        // Stránka za koncem (smazání v jiné záložce) — na poslední, která existuje.
        const lastPage = Math.max(1, Math.ceil(page.totalCount / PAGE_SIZE));
        if (this.pageIndex() > lastPage) {
          this.pageIndex.set(lastPage);
          this.load(silent);
          return;
        }
        this.items.set(page.items);
        this.totalCount.set(page.totalCount);
        this.canWrite.set(page.canWrite);
        if (!page.canWrite) this.composing.set(false);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        if (err instanceof GraphQlAppError && err.code === ErrorCode.FeedbackRequiresLogin) {
          void this.router.navigate(['/login'], { queryParams: { returnUrl: '/feedback' } });
          return;
        }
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

  protected openCompose(): void {
    this.composing.set(true);
  }

  protected onCreated(thread: FeedbackThreadDetail): void {
    // Kdo napsal sám od sebe, toho už nenápadná výzva nemá k čemu vybízet.
    this.feedbackPrompt.markWritingFeedback();
    this.composing.set(false);
    void this.router.navigate(['/feedback', thread.id], {
      state: { [FEEDBACK_CREATED_STATE]: true },
    });
  }

  protected onPageIndexChange(pageIndex: number): void {
    this.pageIndex.set(pageIndex);
    this.load();
  }
}
