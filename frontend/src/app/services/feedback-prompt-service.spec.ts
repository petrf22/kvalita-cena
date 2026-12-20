import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PROMPT_THRESHOLDS,
  FEEDBACK_PROMPT_CLOCK,
  FeedbackPromptService,
} from './feedback-prompt-service';
import { FeedbackService, FeedbackSettings } from './feedback-service';

const DAY_MS = 24 * 60 * 60 * 1000;
const START = new Date('2026-12-01T10:00:00Z');

/**
 * Nenápadná výzva ke zpětné vazbě — hodiny a `feedbackSettings` řídí test sám (lehký fake
 * `FeedbackService` jako v `notice-feed-service.spec.ts`), stav žije v localStorage.
 */
describe('FeedbackPromptService', () => {
  let now: Date;
  let settings: ReturnType<typeof signal<FeedbackSettings | null>>;

  function service(): FeedbackPromptService {
    return TestBed.inject(FeedbackPromptService);
  }

  function advanceDays(days: number): void {
    now = new Date(now.getTime() + days * DAY_MS);
  }

  beforeEach(() => {
    localStorage.clear();
    now = START;
    settings = signal<FeedbackSettings | null>(null);
    TestBed.configureTestingModule({
      providers: [
        { provide: FEEDBACK_PROMPT_CLOCK, useValue: () => now },
        { provide: FeedbackService, useValue: { settings, ensureSettings: () => {} } },
      ],
    });
  });

  it('stays hidden on first launch and records it', () => {
    expect(service().visible()).toBe(false);
    const stored = JSON.parse(localStorage.getItem('kac.feedbackPrompt')!);
    expect(stored.firstLaunchAt).toBe(START.toISOString());
  });

  it('shows after the configured number of saved prices', () => {
    const prompt = service();
    for (let i = 0; i < DEFAULT_PROMPT_THRESHOLDS.afterUses - 1; i++) prompt.recordSuccessfulUse();
    expect(prompt.visible()).toBe(false);
    prompt.recordSuccessfulUse();
    expect(prompt.visible()).toBe(true);
  });

  it('shows after the configured number of days since first launch', () => {
    const prompt = service();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays - 1);
    prompt.refresh();
    expect(prompt.visible()).toBe(false);
    advanceDays(1);
    prompt.refresh();
    expect(prompt.visible()).toBe(true);
  });

  it('uses thresholds from feedbackSettings when they arrive', () => {
    const prompt = service();
    prompt.recordSuccessfulUse();
    expect(prompt.visible()).toBe(false);
    settings.set({
      githubIssuesUrl: null,
      minSubjectLength: 3,
      maxSubjectLength: 120,
      maxBodyLength: 2000,
      maxRatingCommentLength: 300,
      promptAfterUses: 1,
      promptAfterDays: 100,
      promptSnoozeDays: 7,
      promptMaxDismissals: 3,
    });
    expect(prompt.visible()).toBe(true);
  });

  it('snoozes on "Not now" and comes back after the snooze period', () => {
    const prompt = service();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays);
    prompt.refresh();
    expect(prompt.visible()).toBe(true);

    prompt.dismiss();
    expect(prompt.visible()).toBe(false);

    advanceDays(DEFAULT_PROMPT_THRESHOLDS.snoozeDays - 1);
    prompt.refresh();
    expect(prompt.visible()).toBe(false);

    advanceDays(1);
    prompt.refresh();
    expect(prompt.visible()).toBe(true);
  });

  it('never shows again after the second dismissal', () => {
    const prompt = service();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays);
    prompt.dismiss();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.snoozeDays);
    prompt.refresh();
    expect(prompt.visible()).toBe(true);

    prompt.dismiss();
    advanceDays(365);
    prompt.refresh();
    expect(prompt.visible()).toBe(false);
  });

  it('never shows again after a rating, only thanks until closed', () => {
    const prompt = service();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays);
    prompt.refresh();
    prompt.markRated();
    expect(prompt.thanked()).toBe(true);
    expect(prompt.visible()).toBe(true);

    prompt.closeThanks();
    expect(prompt.visible()).toBe(false);
    advanceDays(365);
    prompt.refresh();
    expect(prompt.visible()).toBe(false);
  });

  it('never shows again after choosing to write feedback', () => {
    const prompt = service();
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays);
    prompt.markWritingFeedback();
    prompt.refresh();
    expect(prompt.visible()).toBe(false);
  });

  it('keeps the state across app restarts', () => {
    service().recordSuccessfulUse();
    service().dismiss();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: FEEDBACK_PROMPT_CLOCK, useValue: () => now },
        { provide: FeedbackService, useValue: { settings, ensureSettings: () => {} } },
      ],
    });
    const stored = JSON.parse(localStorage.getItem('kac.feedbackPrompt')!);
    expect(stored).toMatchObject({ firstLaunchAt: START.toISOString(), uses: 1, dismissals: 1 });
    advanceDays(DEFAULT_PROMPT_THRESHOLDS.afterDays);
    expect(service().visible()).toBe(false);
  });

  it('treats broken storage as a first launch', () => {
    localStorage.setItem('kac.feedbackPrompt', '{broken');
    expect(service().visible()).toBe(false);
    expect(JSON.parse(localStorage.getItem('kac.feedbackPrompt')!).uses).toBe(0);
  });
});
