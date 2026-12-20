import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { FeedbackService } from './feedback-service';

/** Stav výzvy — žije jen v localStorage, server o něm nic neví (docs/soukromi.md, „Zpětná vazba"). */
export interface FeedbackPromptState {
  /** První spuštění appky v tomhle prohlížeči (ISO). */
  readonly firstLaunchAt: string;
  /** Kolikrát uživatel úspěšně uložil ceny. */
  readonly uses: number;
  /** Kolikrát zvolil „Teď ne". */
  readonly dismissals: number;
  /** Do kdy je výzva odložená (ISO); `null` = neodložená. */
  readonly snoozedUntil: string | null;
  /** Ohodnotil(a) nebo šel/šla psát připomínku — výzva se už nikdy neukáže. */
  readonly done: boolean;
}

export interface FeedbackPromptThresholds {
  readonly afterUses: number;
  readonly afterDays: number;
  readonly snoozeDays: number;
  readonly maxDismissals: number;
}

/**
 * Výchozí prahy pro případ, že `feedbackSettings` nedorazilo (offline) — stejné hodnoty jako
 * `app.feedback.prompt.*` v backendovém `application.yml`. Zdroj pravdy je server.
 */
export const DEFAULT_PROMPT_THRESHOLDS: FeedbackPromptThresholds = {
  afterUses: 5,
  afterDays: 14,
  snoozeDays: 30,
  maxDismissals: 2,
};

/** Hodiny výzvy — test je podstrčí, ať nemusí čekat čtrnáct dní. */
export const FEEDBACK_PROMPT_CLOCK = new InjectionToken<() => Date>('FEEDBACK_PROMPT_CLOCK', {
  providedIn: 'root',
  factory: () => () => new Date(),
});

const STORAGE_KEY = 'kac.feedbackPrompt';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Má se výzva ukázat? Po hodnocení nebo „Napsat připomínku" už nikdy, po `maxDismissals`
 * odmítnutích taky ne; během odkladu ne. Jinak až po `afterUses` uložených cenách NEBO
 * `afterDays` dnech od prvního spuštění — co nastane dřív.
 */
export function isPromptDue(
  state: FeedbackPromptState,
  thresholds: FeedbackPromptThresholds,
  now: Date,
): boolean {
  if (state.done || state.dismissals >= thresholds.maxDismissals) return false;
  if (state.snoozedUntil && now.getTime() < Date.parse(state.snoozedUntil)) return false;
  const daysSinceFirstLaunch = (now.getTime() - Date.parse(state.firstLaunchAt)) / DAY_MS;
  return state.uses >= thresholds.afterUses || daysSinceFirstLaunch >= thresholds.afterDays;
}

/**
 * Nenápadná výzva ke zpětné vazbě — karta na úvodní stránce hledání, ne modál
 * (`features/feedback/feedback-prompt-card.ts`). Prahy bere z `feedbackSettings`, bez nich
 * z {@link DEFAULT_PROMPT_THRESHOLDS}. Služba se vytváří už v shellu appky (`app.ts`), aby
 * „první spuštění" znamenalo opravdu první otevření appky, ne první návštěvu hledání.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackPromptService {
  private readonly feedback = inject(FeedbackService);
  private readonly clock = inject(FEEDBACK_PROMPT_CLOCK);

  private readonly state = signal<FeedbackPromptState>(this.restore());
  /** Čas posledního vyhodnocení — výzva se nepřepočítává každou vteřinu, jen při {@link refresh}. */
  private readonly now = signal(this.clock());
  /** Poděkování po odeslaném hodnocení — jen do odchodu ze stránky, neukládá se. */
  private readonly thankedSignal = signal(false);

  readonly thresholds = computed<FeedbackPromptThresholds>(() => {
    const settings = this.feedback.settings();
    if (!settings) return DEFAULT_PROMPT_THRESHOLDS;
    return {
      afterUses: settings.promptAfterUses,
      afterDays: settings.promptAfterDays,
      snoozeDays: settings.promptSnoozeDays,
      maxDismissals: settings.promptMaxDismissals,
    };
  });

  /** Ukázat kartu (výzvu, nebo ještě poděkování po hodnocení)? */
  readonly visible = computed(
    () => this.thankedSignal() || isPromptDue(this.state(), this.thresholds(), this.now()),
  );
  readonly thanked = this.thankedSignal.asReadonly();

  /** Přepočítá výzvu k aktuálnímu času a dotáhne prahy ze serveru (volá úvodní stránka). */
  refresh(): void {
    this.now.set(this.clock());
    this.feedback.ensureSettings();
  }

  /** Úspěšně uložené ceny (`submitObservations`) — jedno odeslání formuláře = jedno použití. */
  recordSuccessfulUse(): void {
    this.update((state) => ({ ...state, uses: state.uses + 1 }));
  }

  /** „Teď ne" — odklad o `snoozeDays`; po `maxDismissals` odmítnutích už nikdy. */
  dismiss(): void {
    const now = this.clock();
    const snoozeMs = this.thresholds().snoozeDays * DAY_MS;
    this.update((state) => ({
      ...state,
      dismissals: state.dismissals + 1,
      snoozedUntil: new Date(now.getTime() + snoozeMs).toISOString(),
    }));
  }

  /** Hodnocení 👍/👎 odešlo — výzva se už neukáže, karta jen poděkuje. */
  markRated(): void {
    this.thankedSignal.set(true);
    this.update((state) => ({ ...state, done: true }));
  }

  /** „Napsat připomínku" — uživatel jde psát, výzva už splnila účel. */
  markWritingFeedback(): void {
    this.update((state) => ({ ...state, done: true }));
  }

  /** Karta s poděkováním zmizí (zavření nebo odchod ze stránky). */
  closeThanks(): void {
    this.thankedSignal.set(false);
  }

  private update(change: (state: FeedbackPromptState) => FeedbackPromptState): void {
    const next = change(this.state());
    this.state.set(next);
    this.now.set(this.clock());
    writeState(next);
  }

  /** Uložený stav, nebo nový od teď — rozbitý záznam se bere jako první spuštění. */
  private restore(): FeedbackPromptState {
    const stored = parseState(readStorage());
    if (stored) return stored;
    const fresh: FeedbackPromptState = {
      firstLaunchAt: this.clock().toISOString(),
      uses: 0,
      dismissals: 0,
      snoozedUntil: null,
      done: false,
    };
    writeState(fresh);
    return fresh;
  }
}

function parseState(raw: string | null): FeedbackPromptState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<FeedbackPromptState>;
    if (typeof value.firstLaunchAt !== 'string' || Number.isNaN(Date.parse(value.firstLaunchAt))) {
      return null;
    }
    return {
      firstLaunchAt: value.firstLaunchAt,
      uses: typeof value.uses === 'number' ? value.uses : 0,
      dismissals: typeof value.dismissals === 'number' ? value.dismissals : 0,
      snoozedUntil: typeof value.snoozedUntil === 'string' ? value.snoozedUntil : null,
      done: value.done === true,
    };
  } catch {
    return null;
  }
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Zápis selže v soukromém režimu některých prohlížečů — výzva pak platí jen do zavření stránky. */
function writeState(state: FeedbackPromptState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Bez úložiště to jde i tak, jen se stav nepřenese do další návštěvy.
  }
}
