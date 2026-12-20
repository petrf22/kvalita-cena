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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Subscription } from 'rxjs';
import {
  ClientKind,
  ErrorCode,
  FeedbackAuthorKind,
  FeedbackThreadStatus,
} from '../../models/generated/enums';
import { ConnectivityService, isNetworkError } from '../../services/connectivity-service';
import { FeedbackService, FeedbackThreadDetail } from '../../services/feedback-service';
import { FormatService } from '../../services/format-service';
import { GraphQlAppError } from '../../services/graphql-service';
import {
  CLIENT_KIND_KEYS,
  FEEDBACK_THREAD_STATUS_KEYS,
  FEEDBACK_THREAD_TYPE_KEYS,
} from '../../shared/enum-labels';
import { onAccountChange } from '../../shared/account-change';
import { translateError } from '../../shared/error-message';
import { FEEDBACK_CREATED_STATE, feedbackStatusColor } from './feedback-display';

/** Strop odpovědi, dokud nedorazí `feedbackSettings` — stejný jako výchozí na serveru. */
const FALLBACK_MAX_BODY_LENGTH = 2000;

type DetailState = 'loading' | 'ready' | 'error' | 'offline' | 'notFound';

/**
 * Detail vlastního vlákna zpětné vazby — konverzace se správcem, odpověď (dokud to server
 * dovolí: `canReply`) a trvalé smazání. Otevření označí odpovědi správce za přečtené, odznak
 * se proto obnoví (`FeedbackService.myThread`). Texty zpráv jsou vždy jen interpolace s
 * `white-space: pre-wrap`, nikdy HTML (docs/soukromi.md, „Zpětná vazba").
 *
 * Cizí nebo smazané vlákno vrací server jako `FEEDBACK_NOT_FOUND` — stránka to řekne
 * a nabídne návrat na seznam, místo obecné chyby se „Zkusit znovu", které by nikdy nepomohlo.
 */
@Component({
  selector: 'app-feedback-thread-page',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTagModule,
    TranslocoDirective,
    TranslocoPipe,
  ],
  providers: [provideTranslocoScope('feedback')],
  templateUrl: './feedback-thread-page.html',
  styleUrls: ['../../shared/screen-states.css', './feedback-thread-page.css'],
})
export class FeedbackThreadPage {
  private readonly feedbackService = inject(FeedbackService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly format = inject(FormatService);

  protected readonly typeKeys = FEEDBACK_THREAD_TYPE_KEYS;
  protected readonly statusKeys = FEEDBACK_THREAD_STATUS_KEYS;
  protected readonly statusColor = feedbackStatusColor;
  protected readonly Admin = FeedbackAuthorKind.Admin;

  protected readonly state = signal<DetailState>('loading');
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly thread = signal<FeedbackThreadDetail | null>(null);
  /** Vlákno právě vzniklo (přišlo se z formuláře) — poděkování nad konverzací. */
  protected readonly justCreated = signal(
    (history.state as Record<string, unknown> | null)?.[FEEDBACK_CREATED_STATE] === true,
  );

  protected readonly reply = signal('');
  protected readonly replying = signal(false);
  protected readonly replyError = signal<string | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected readonly maxBody = computed(
    () => this.feedbackService.settings()?.maxBodyLength ?? FALLBACK_MAX_BODY_LENGTH,
  );
  protected readonly closed = computed(() => this.thread()?.status === FeedbackThreadStatus.Closed);
  /** Platforma ze serveru (`WEB`/`ANDROID`) jako popisek; neznámou hodnotu ukáže syrově. */
  protected readonly platformLabel = computed(() => {
    const platform = this.thread()?.techInfo?.platform;
    if (!platform) return null;
    const key = CLIENT_KIND_KEYS[platform as ClientKind];
    return key ? this.transloco.translate(key) : platform;
  });

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  private loadSubscription: Subscription | null = null;
  private actionSubscription: Subscription | null = null;

  constructor() {
    this.feedbackService.ensureSettings();
    this.load();
    this.connectivity.reconnected$.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.state() === 'offline' || this.state() === 'error') this.load();
    });
    // Soukromá konverzace patří jen autorovi: po odhlášení nebo převzetí jiného účtu (jiná
    // záložka) zmizí i s rozepsanou odpovědí. Cizímu účtu server vlákno nevydá (notFound).
    onAccountChange((account) => {
      this.loadSubscription?.unsubscribe();
      this.actionSubscription?.unsubscribe();
      this.thread.set(null);
      this.reply.set('');
      this.replying.set(false);
      this.replyError.set(null);
      this.deleting.set(false);
      this.deleteError.set(null);
      this.justCreated.set(false);
      if (account === null) {
        this.state.set('loading');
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
    this.loadSubscription = this.feedbackService.myThread(this.id).subscribe({
      next: (thread) => {
        this.thread.set(thread);
        this.state.set('ready');
      },
      error: (err: unknown) => this.handleLoadError(err),
    });
  }

  protected sendReply(): void {
    const body = this.reply().trim();
    if (!body || this.replying()) return;
    this.replying.set(true);
    this.replyError.set(null);
    this.actionSubscription = this.feedbackService.reply(this.id, body).subscribe({
      next: (thread) => {
        this.replying.set(false);
        this.reply.set('');
        this.justCreated.set(false);
        this.thread.set(thread);
      },
      error: (err: unknown) => {
        this.replying.set(false);
        this.replyError.set(this.actionError(err, 'feedback.thread.replyOffline'));
        // Vlákno mezitím správce uzavřel nebo funkci zablokoval — formulář už nemá smysl.
        if (err instanceof GraphQlAppError && err.code === ErrorCode.FeedbackThreadClosed) {
          this.thread.update(
            (thread) =>
              thread && { ...thread, canReply: false, status: FeedbackThreadStatus.Closed },
          );
        } else if (err instanceof GraphQlAppError && err.code === ErrorCode.FeedbackUnavailable) {
          this.thread.update((thread) => thread && { ...thread, canReply: false });
        }
      },
    });
  }

  protected deleteThread(): void {
    this.deleting.set(true);
    this.deleteError.set(null);
    this.actionSubscription = this.feedbackService.deleteThread(this.id).subscribe({
      next: () => {
        this.deleting.set(false);
        void this.router.navigate(['/feedback']);
      },
      error: (err: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(this.actionError(err, 'feedback.thread.deleteOffline'));
      },
    });
  }

  private handleLoadError(err: unknown): void {
    if (err instanceof GraphQlAppError) {
      if (err.code === ErrorCode.FeedbackRequiresLogin) {
        void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return;
      }
      if (err.code === ErrorCode.FeedbackNotFound) {
        this.state.set('notFound');
        return;
      }
    }
    if (isNetworkError(err)) {
      this.state.set('offline');
      return;
    }
    this.errorMessage.set(translateError(err, this.transloco));
    this.state.set('error');
  }

  /** Offline je u akce věcný stav (text zůstává ve formuláři), ne „něco se pokazilo". */
  private actionError(err: unknown, offlineKey: string): string {
    return isNetworkError(err)
      ? this.transloco.translate(offlineKey)
      : translateError(err, this.transloco);
  }
}
