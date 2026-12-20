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
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable, Subscription } from 'rxjs';
import {
  ClientKind,
  ErrorCode,
  FeedbackAuthorKind,
  FeedbackThreadStatus,
} from '../../models/generated/enums';
import {
  AdminFeedbackMessage,
  AdminFeedbackService,
  AdminFeedbackThread,
} from '../../services/admin-feedback-service';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FeedbackService } from '../../services/feedback-service';
import { FormatService } from '../../services/format-service';
import { GraphQlAppError } from '../../services/graphql-service';
import {
  CLIENT_KIND_KEYS,
  FEEDBACK_THREAD_STATUS_KEYS,
  FEEDBACK_THREAD_TYPE_KEYS,
} from '../../shared/enum-labels';
import { onAccountChange } from '../../shared/account-change';
import { translateError } from '../../shared/error-message';
import { feedbackStatusColor } from '../feedback/feedback-display';
import { BLOCK_DURATIONS, BlockDuration, blockUntil } from './block-duration';

/** Strop zprávy, dokud nedorazí `feedbackSettings` — stejný jako výchozí na serveru. */
const FALLBACK_MAX_BODY_LENGTH = 2000;

type DetailState = 'loading' | 'ready' | 'error' | 'offline' | 'notFound';
type ComposeMode = 'reply' | 'note';

/**
 * Detail vlákna pro správce — konverzace včetně interních poznámek a skrytých zpráv (obojí
 * vizuálně odlišené, uživatel je nevidí), odpověď nebo interní poznámka, změna stavu,
 * skrytí/odkrytí zprávy a blokace autora (jen funkce zpětné vazby, ne účtu). Každá mutace
 * vrací celé vlákno, stránka ho jen vymění. Otevření posune vlákno z NEW na READ.
 */
@Component({
  selector: 'app-admin-feedback-thread-page',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    TranslocoDirective,
    TranslocoPipe,
  ],
  providers: [provideTranslocoScope('admin-feedback')],
  templateUrl: './admin-feedback-thread-page.html',
  styleUrls: ['../../shared/screen-states.css', './admin-feedback-thread-page.css'],
})
export class AdminFeedbackThreadPage {
  private readonly adminFeedback = inject(AdminFeedbackService);
  private readonly feedbackService = inject(FeedbackService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly typeKeys = FEEDBACK_THREAD_TYPE_KEYS;
  protected readonly statusKeys = FEEDBACK_THREAD_STATUS_KEYS;
  protected readonly statusOptions = Object.values(FeedbackThreadStatus);
  protected readonly statusColor = feedbackStatusColor;
  protected readonly Admin = FeedbackAuthorKind.Admin;
  protected readonly blockDurations = BLOCK_DURATIONS;

  protected readonly state = signal<DetailState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly thread = signal<AdminFeedbackThread | null>(null);
  /**
   * Hodnota výběru stavu — zvlášť od vlákna, aby se po neúspěšné změně dala vrátit na uložený
   * stav (vazba přímo na `thread.status` by se nepřekreslila, hodnota vlákna se nezměnila).
   */
  protected readonly selectedStatus = signal<FeedbackThreadStatus | null>(null);
  /** Chyba poslední akce (odpověď, stav, skrytí, blokace) — nad konverzací. */
  protected readonly actionError = signal<string | null>(null);
  /** Co právě běží — `status`, `compose`, `block`, `unblock` nebo id skrývané zprávy. */
  protected readonly busy = signal<string | null>(null);

  protected readonly composeMode = signal<ComposeMode>('reply');
  protected readonly composeBody = signal('');

  protected readonly blockFormOpen = signal(false);
  protected readonly blockReason = signal('');
  protected readonly blockDuration = signal<BlockDuration>('forever');
  protected readonly blockCustomDate = signal<Date | null>(null);
  protected readonly blockAttempted = signal(false);

  protected readonly maxBody = computed(
    () => this.feedbackService.settings()?.maxBodyLength ?? FALLBACK_MAX_BODY_LENGTH,
  );
  protected readonly platformLabel = computed(() => {
    const platform = this.thread()?.techInfo?.platform;
    if (!platform) return null;
    const key = CLIENT_KIND_KEYS[platform as ClientKind];
    return key ? this.transloco.translate(key) : platform;
  });
  protected readonly blockReasonInvalid = computed(() => !this.blockReason().trim());
  protected readonly blockDateInvalid = computed(
    () => this.blockDuration() === 'custom' && this.blockCustomDate() === null,
  );

  /** Vlastní konec blokace jen v budoucnu — dnešek a dřív nedává smysl. */
  protected readonly disabledBlockDate = (date: Date): boolean => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return date.getTime() <= today.getTime();
  };

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private loadSubscription: Subscription | null = null;
  private actionSubscription: Subscription | null = null;

  constructor() {
    this.feedbackService.ensureSettings();
    this.load();
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() === 'offline' || this.state() === 'error') this.load();
    });
    // Guard ověřil správce jen při navigaci. Jiný účet (nebo odhlášení) v jiné záložce nesmí
    // nechat na obrazovce soukromé zprávy, skryté příspěvky a interní poznámky — zahodit vše
    // a nechat rozhodnout server (ne-správce dostane FEEDBACK_REQUIRES_ADMIN → pryč).
    onAccountChange((account) => {
      this.clearPrivateData();
      if (account === null) {
        void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return;
      }
      this.load();
    });
    inject(DestroyRef).onDestroy(() => {
      this.loadSubscription?.unsubscribe();
      this.actionSubscription?.unsubscribe();
    });
  }

  protected load(): void {
    this.state.set('loading');
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.adminFeedback.thread(this.id).subscribe({
      next: (thread) => {
        this.applyThread(thread);
        this.state.set('ready');
      },
      error: (err: unknown) => {
        if (err instanceof GraphQlAppError && err.code === ErrorCode.FeedbackNotFound) {
          this.state.set('notFound');
          return;
        }
        if (err instanceof GraphQlAppError && err.code === ErrorCode.FeedbackRequiresAdmin) {
          void this.router.navigate(['/']);
          return;
        }
        if (isNetworkError(err)) {
          this.state.set('offline');
          return;
        }
        this.errorMessage.set(translateError(err, this.transloco));
        this.state.set('error');
      },
    });
  }

  protected messageLabelKey(message: AdminFeedbackMessage): string {
    if (message.internal) return 'admin-feedback.thread.internal';
    return message.authorKind === this.Admin
      ? 'admin-feedback.thread.admin'
      : 'admin-feedback.thread.user';
  }

  protected setStatus(status: FeedbackThreadStatus): void {
    this.selectedStatus.set(status);
    if (status === this.thread()?.status) return;
    this.run('status', this.adminFeedback.setStatus(this.id, status));
  }

  protected toggleHidden(message: AdminFeedbackMessage): void {
    this.run(message.id, this.adminFeedback.setMessageHidden(message.id, !message.hidden));
  }

  protected submitCompose(): void {
    const body = this.composeBody().trim();
    if (!body) return;
    const action =
      this.composeMode() === 'note'
        ? this.adminFeedback.addNote(this.id, body)
        : this.adminFeedback.reply(this.id, body);
    this.run('compose', action, () => this.composeBody.set(''));
  }

  protected submitBlock(): void {
    this.blockAttempted.set(true);
    if (this.blockReasonInvalid() || this.blockDateInvalid()) return;
    const until = blockUntil(this.blockDuration(), new Date(), this.blockCustomDate());
    this.run(
      'block',
      this.adminFeedback.blockUser(this.id, this.blockReason().trim(), until),
      () => {
        this.blockFormOpen.set(false);
        this.blockReason.set('');
        this.blockDuration.set('forever');
        this.blockCustomDate.set(null);
        this.blockAttempted.set(false);
      },
    );
  }

  protected unblock(): void {
    this.run('unblock', this.adminFeedback.unblockUser(this.id));
  }

  /** Jedna akce naráz; výsledkem je vždy celé vlákno ze serveru. */
  private run(key: string, action: Observable<AdminFeedbackThread>, onSuccess?: () => void): void {
    if (this.busy()) return;
    this.busy.set(key);
    this.actionError.set(null);
    this.actionSubscription = action.subscribe({
      next: (thread) => {
        this.busy.set(null);
        this.applyThread(thread);
        onSuccess?.();
      },
      error: (err: unknown) => {
        this.busy.set(null);
        this.selectedStatus.set(this.thread()?.status ?? null);
        this.actionError.set(
          isNetworkError(err)
            ? this.transloco.translate('admin-feedback.actionOffline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  /** Změna účtu: zrušit rozběhnuté požadavky a zahodit vlákno i rozepsané texty. */
  private clearPrivateData(): void {
    this.loadSubscription?.unsubscribe();
    this.actionSubscription?.unsubscribe();
    this.busy.set(null);
    this.thread.set(null);
    this.selectedStatus.set(null);
    this.actionError.set(null);
    this.composeBody.set('');
    this.blockFormOpen.set(false);
    this.blockReason.set('');
    this.blockAttempted.set(false);
    this.state.set('loading');
  }

  private applyThread(thread: AdminFeedbackThread): void {
    this.thread.set(thread);
    this.selectedStatus.set(thread.status);
  }
}
