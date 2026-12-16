import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth-service';
import { NoticeFeedService } from './notice-feed-service';
import { NoticeService } from './notice-service';

type Match = { notice: { id: string }; matchedAt: string };

/**
 * Odznak nových upozornění k vlastnímu zboží a nastavení přehledu — závislosti jsou lehké
 * fakes (stejně jako `country-service.spec.ts`), dotaz `newNoticeMatches` řídí test sám přes
 * `Subject`, ať jde ověřit i pozdě doběhlou odpověď.
 */
describe('NoticeFeedService', () => {
  let account: ReturnType<typeof signal<string | null>>;
  let requests: {
    since: string | null;
    categories: readonly string[] | null;
    reply: Subject<Match[]>;
  }[];

  beforeEach(() => {
    localStorage.clear();
    account = signal<string | null>(null);
    requests = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { accountUid: account } },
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
    localStorage.setItem('kac.notices.seenAt.A', '2026-12-10T00:00:00.000Z');
    account.set('A');
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    expect(requests).toHaveLength(1);
    expect(requests[0].since).toBe('2026-12-10T00:00:00.000Z');
    requests[0].reply.next([
      { notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' },
      { notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' },
      { notice: { id: '2' }, matchedAt: '2026-12-12T08:00:00Z' },
    ]);
    expect(service.newCount()).toBe(2);
  });

  it('asks again when the category filter changes', () => {
    account.set('A');
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    service.setPrefs({ countries: null, categories: ['drogerie'] });
    TestBed.tick();
    expect(requests.map((request) => request.categories)).toEqual([null, ['drogerie']]);
  });

  it('opening the overview clears the badge, even against a late reply', () => {
    account.set('A');
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    const late = requests[0].reply;
    service.markSeen(['2099-01-01T00:00:00Z']);
    expect(service.newCount()).toBe(0);
    expect(localStorage.getItem('kac.notices.seenAt.A')).toBe('2099-01-01T00:00:00.000Z');
    // Odpověď na dotaz z doby před otevřením přehledu odznak nevrátí.
    late.next([{ notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' }]);
    expect(service.newCount()).toBe(0);
  });

  it('logging out clears the badge', () => {
    account.set('A');
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    requests[0].reply.next([{ notice: { id: '1' }, matchedAt: '2026-12-11T08:00:00Z' }]);
    expect(service.newCount()).toBe(1);
    account.set(null);
    TestBed.tick();
    expect(service.newCount()).toBe(0);
  });

  it('keeps the last seen time per account', () => {
    localStorage.setItem('kac.notices.seenAt', '2099-01-01T00:00:00.000Z');
    account.set('A');
    const service = TestBed.inject(NoticeFeedService);
    TestBed.tick();
    // Starý klíč sdílený celým prohlížečem se nepoužije a smaže.
    expect(localStorage.getItem('kac.notices.seenAt')).toBeNull();
    expect(requests[0].since).toBeNull();
    service.markSeen(['2026-12-20T00:00:00Z']);

    account.set(null);
    TestBed.tick();
    account.set('B');
    TestBed.tick();
    // Účet B na stejném zařízení nedědí čas přečtení účtu A.
    expect(requests.at(-1)!.since).toBeNull();
    expect(service.lastSeenAt()).toBeNull();

    account.set(null);
    TestBed.tick();
    account.set('A');
    TestBed.tick();
    expect(service.lastSeenAt()).not.toBeNull();
  });
});
