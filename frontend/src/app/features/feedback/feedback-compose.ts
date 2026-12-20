import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { ClientKind, FeedbackThreadType } from '../../models/generated/enums';
import { isNetworkError } from '../../services/connectivity-service';
import {
  FeedbackService,
  FeedbackSettings,
  FeedbackThreadDetail,
} from '../../services/feedback-service';
import { FormatService } from '../../services/format-service';
import { LanguageService } from '../../services/language-service';
import { CLIENT_KIND_KEYS, FEEDBACK_THREAD_TYPE_KEYS } from '../../shared/enum-labels';
import { translateError } from '../../shared/error-message';
import { APP_VERSION } from '../../version';
import { buildTechInfo, describeClient } from './tech-info';

/**
 * Limity formuláře, dokud nedorazí `feedbackSettings` (offline) — stejné jako výchozí
 * `app.feedback.*` na serveru, který je stejně vynucuje sám.
 */
const FALLBACK_LIMITS = { minSubjectLength: 3, maxSubjectLength: 120, maxBodyLength: 2000 };

/** Pořadí v nabídce typu — od nejčastějšího důvodu psaní. */
const TYPE_ORDER: readonly FeedbackThreadType[] = [
  FeedbackThreadType.Bug,
  FeedbackThreadType.Idea,
  FeedbackThreadType.Question,
  FeedbackThreadType.Praise,
];

/**
 * Nové vlákno zpětné vazby. Technické údaje jsou výchozí přiložené, ale uživatel vidí PŘESNĚ,
 * co odejde (verze appky, platforma, systém a prohlížeč, jazyk appky) — po odškrtnutí se pošle
 * `techInfo: null` a nic dalšího se nesbírá (docs/soukromi.md, „Zpětná vazba"). Platformu
 * doplní server z hlavičky požadavku, náhled ji proto jen ukazuje.
 */
@Component({
  selector: 'app-feedback-compose',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzFormModule,
    NzInputModule,
    NzRadioModule,
    TranslocoDirective,
    TranslocoPipe,
  ],
  templateUrl: './feedback-compose.html',
  styleUrl: './feedback-compose.css',
})
export class FeedbackCompose {
  private readonly feedbackService = inject(FeedbackService);
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  protected readonly format = inject(FormatService);

  readonly settings = input<FeedbackSettings | null>(null);
  readonly created = output<FeedbackThreadDetail>();
  readonly cancelled = output<void>();

  protected readonly typeOptions = TYPE_ORDER;
  protected readonly typeKeys = FEEDBACK_THREAD_TYPE_KEYS;
  protected readonly platformKey = CLIENT_KIND_KEYS[ClientKind.Web];
  protected readonly appVersion = APP_VERSION;
  /** Systém a prohlížeč — spočítá se jednou, náhled i odeslání musí ukázat totéž. */
  protected readonly clientDescription =
    typeof navigator === 'undefined' ? null : describeClient(navigator);
  protected readonly locale = this.language.lang;

  protected readonly type = signal<FeedbackThreadType | null>(null);
  protected readonly subject = signal('');
  protected readonly body = signal('');
  protected readonly attachTechInfo = signal(true);
  protected readonly submitAttempted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);

  protected readonly minSubject = computed(
    () => this.settings()?.minSubjectLength ?? FALLBACK_LIMITS.minSubjectLength,
  );
  protected readonly maxSubject = computed(
    () => this.settings()?.maxSubjectLength ?? FALLBACK_LIMITS.maxSubjectLength,
  );
  protected readonly maxBody = computed(
    () => this.settings()?.maxBodyLength ?? FALLBACK_LIMITS.maxBodyLength,
  );

  protected readonly typeInvalid = computed(() => this.type() === null);
  protected readonly subjectInvalid = computed(() => {
    const length = this.subject().trim().length;
    return length < this.minSubject() || length > this.maxSubject();
  });
  protected readonly bodyInvalid = computed(() => {
    const length = this.body().trim().length;
    return length === 0 || length > this.maxBody();
  });

  protected submit(): void {
    this.submitAttempted.set(true);
    const type = this.type();
    if (!type || this.subjectInvalid() || this.bodyInvalid() || this.submitting()) return;

    this.submitting.set(true);
    this.submitError.set(null);
    this.feedbackService
      .createThread({
        type,
        subject: this.subject().trim(),
        body: this.body().trim(),
        techInfo: this.attachTechInfo()
          ? buildTechInfo(this.appVersion, this.clientDescription, this.locale())
          : null,
      })
      .subscribe({
        next: (thread) => {
          this.submitting.set(false);
          this.created.emit(thread);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.submitError.set(
            isNetworkError(err)
              ? this.transloco.translate('feedback.compose.offline')
              : translateError(err, this.transloco),
          );
        },
      });
  }
}
