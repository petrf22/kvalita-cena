import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth-service';
import { NoticeFeedService } from './notice-feed-service';
import { NoticeService } from './notice-service';

type Match = { notice: { id: string; publishedAt: string } };

/**
 * Odznak nových upozornění k vlastnímu zboží a nastavení přehledu — závislosti jsou lehké
 * fakes (stejně jako `country-service.spec.ts`), dotaz `newNoticeMatches` řídí test sám přes
 * `Subject`, ať jde ověřit i pozdě doběhlou odpověď.
 */
describe('NoticeFeedService', () => {
  let loggedIn: ReturnType<typeof signal<boolean>>;
  let requests: {
    since: string | null;
    categories: readonly string[] | null;
    reply: Subject<Match[]>;
  }[];

  beforeEach(() => {
    localStorage.clear();
    loggedIn = signal(false);
    requests = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isLoggedIn: loggedIn } },
        {
          provide: NoticeService,
          useValue: {
            newNoticeMatches: (since: string | null, categories: readonly string[] | null) => {
              const reply = new Subject<Match[]>();
              requests.push({ since, categories, reply });
              return reply;
            },
          },
        },
      ],
    });
  });

  it('restores stored prefs and ignores broken storage', () => {
    localStorage.setItem('kac.notices.prefs', '{"countries":["DE"],"categories":["potraviny"]}');
    expect(TestBed.inject(NoticeFeedService).prefs()).toEqual({
      countries: ['DE'],
      categories: ['potraviny'],
    });
  });

  it('persists prefs and exposes the category argument', () => {
    const service = TestBed.inject(NoticeFeedService);
    service.setPrefs({ countries: [], categories: ['napoje', 'OTHER'] });
    expect(JSON.parse(localStorage.getItem('kac.notices.prefs')!)).toEqual({
      countries: [],
      categories: ['napoje', 'OTHER'],
    });
    expect(service.categoriesArg()).toEqual(['napoje', 'OTHER', 'nezarazeno']);
  });

  it('does not ask the server for an anonymous user', () => {
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    service.refreshNewCount();
    expect(requests).toEqual([]);
    expect(service.newCount()).toBe(0);
  });

  it('counts notices published after the last visit, each notice once', () => {
    localStorage.setItem('kac.notices.seenAt', '2026-12-10T00:00:00.000Z');
    loggedIn.set(true);
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    expect(requests).toHaveLength(1);
    expect(requests[0].since).toBe('2026-12-10T00:00:00.000Z');
    requests[0].reply.next([
      { notice: { id: '1', publishedAt: '2026-12-11T08:00:00Z' } },
      { notice: { id: '1', publishedAt: '2026-12-11T08:00:00Z' } },
      { notice: { id: '2', publishedAt: '2026-12-12T08:00:00Z' } },
    ]);
    expect(service.newCount()).toBe(2);
  });

  it('asks again when the category filter changes', () => {
    loggedIn.set(true);
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    service.setPrefs({ countries: null, categories: ['drogerie'] });
    TestBed.tick();
    expect(requests.map((request) => request.categories)).toEqual([null, ['drogerie']]);
  });

  it('opening the overview clears the badge, even against a late reply', () => {
    loggedIn.set(true);
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    const late = requests[0].reply;
    service.markSeen(['2099-01-01T00:00:00Z']);
    expect(service.newCount()).toBe(0);
    expect(localStorage.getItem('kac.notices.seenAt')).toBe('2099-01-01T00:00:00.000Z');
    // Odpověď na dotaz z doby před otevřením přehledu odznak nevrátí.
    late.next([{ notice: { id: '1', publishedAt: '2026-12-11T08:00:00Z' } }]);
    expect(service.newCount()).toBe(0);
  });

  it('logging out clears the badge', () => {
    loggedIn.set(true);
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    requests[0].reply.next([{ notice: { id: '1', publishedAt: '2026-12-11T08:00:00Z' } }]);
    expect(service.newCount()).toBe(1);
    loggedIn.set(false);
    TestBed.tick();
    expect(service.newCount()).toBe(0);
  });
});
