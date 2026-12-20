import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoDirective, TranslocoService, provideTranslocoScope } from '@jsverse/transloco';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { FeedbackRatingValue } from '../../models/generated/enums';
import { isNetworkError } from '../../services/connectivity-service';
import { FeedbackPromptService } from '../../services/feedback-prompt-service';
import { FeedbackService } from '../../services/feedback-service';
import { FormatService } from '../../services/format-service';
import { translateError } from '../../shared/error-message';

/** Strop komentáře, dokud nedorazí `feedbackSettings` — stejný jako výchozí na serveru. */
const FALLBACK_MAX_COMMENT_LENGTH = 300;

/**
 * Nenápadná výzva ke zpětné vazbě na úvodní stránce hledání — karta v toku stránky, ne modál,
 * ať nikoho nepřeruší uprostřed práce. Kdy se ukáže, rozhoduje `FeedbackPromptService`; karta
 * jen nabídne 👍/👎 (s volitelným krátkým komentářem, anonymně), přechod na `/feedback` a odklad.
 */
@Component({
  selector: 'app-feedback-prompt-card',
  imports: [FormsModule, NzButtonModule, NzIconModule, NzInputModule, TranslocoDirective],
  providers: [provideTranslocoScope('feedback')],
  templateUrl: './feedback-prompt-card.html',
  styleUrl: './feedback-prompt-card.css',
})
export class FeedbackPromptCard {
  protected readonly prompt = inject(FeedbackPromptService);
  private readonly feedback = inject(FeedbackService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly format = inject(FormatService);

  protected readonly Up = FeedbackRatingValue.Up;
  protected readonly Down = FeedbackRatingValue.Down;

  /** Zvolené hodnocení — `null` = ještě se nevybralo, karta ukazuje úvodní otázku. */
  protected readonly rating = signal<FeedbackRatingValue | null>(null);
  protected readonly comment = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly maxCommentLength = computed(
    () => this.feedback.settings()?.maxRatingCommentLength ?? FALLBACK_MAX_COMMENT_LENGTH,
  );

  constructor() {
    // Poděkování patří jen k právě odeslanému hodnocení — po návratu na hledání už ne.
    inject(DestroyRef).onDestroy(() => this.prompt.closeThanks());
  }

  protected choose(value: FeedbackRatingValue): void {
    this.rating.set(value);
    this.error.set(null);
  }

  protected back(): void {
    this.rating.set(null);
    this.error.set(null);
  }

  protected send(): void {
    const value = this.rating();
    if (!value || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);
    this.feedback.submitRating(value, this.comment().trim() || null).subscribe({
      next: () => {
        this.sending.set(false);
        this.prompt.markRated();
      },
      error: (err: unknown) => {
        this.sending.set(false);
        this.error.set(
          isNetworkError(err)
            ? this.transloco.translate('feedback.prompt.offline')
            : translateError(err, this.transloco),
        );
      },
    });
  }

  protected write(): void {
    this.prompt.markWritingFeedback();
    void this.router.navigate(['/feedback'], { queryParams: { new: 1 } });
  }

  protected notNow(): void {
    this.prompt.dismiss();
  }
}
