import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth-service';
import { FeedbackService } from './feedback-service';
import { GraphQlService } from './graphql-service';

/**
 * Odznak nepřečtených odpovědí správce — anonym se server neptá vůbec (dostal by 0 a prošlý
 * token by odznak tiše vynuloval), přihlášení i přepnutí účtu ho obnoví, odhlášení vynuluje.
 * Dotazy řídí test sám přes `Subject` (stejný vzor jako `notice-feed-service.spec.ts`).
 */
describe('FeedbackService', () => {
  let account: ReturnType<typeof signal<string | null>>;
  let requests: { query: string; reply: Subject<unknown> }[];

  beforeEach(() => {
    account = signal<string | null>(null);
    requests = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { accountUid: account, isLoggedIn: () => account() !== null },
        },
        {
          provide: GraphQlService,
          useValue: {
            execute: (document: { toString(): string }) => {
              const reply = new Subject<unknown>();
              requests.push({ query: document.toString(), reply });
              return reply;
            },
          },
        },
      ],
    });
  });

  function unreadRequests() {
    return requests.filter((r) => r.query.includes('feedbackUnreadCount'));
  }

  it('does not ask the server for an anonymous user', () => {
    const service = TestBed.inject(FeedbackService);
    TestBed.tick();
    service.refreshUnreadCount();
    expect(unreadRequests()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
  });

  it('loads the count after login and resets it after logout', () => {
    const service = TestBed.inject(FeedbackService);
    account.set('A');
    TestBed.tick();
    expect(unreadRequests()).toHaveLength(1);
    unreadRequests()[0].reply.next({ feedbackUnreadCount: 2 });
    expect(service.unreadCount()).toBe(2);

    account.set(null);
    TestBed.tick();
    expect(service.unreadCount()).toBe(0);
  });

  it('asks again when the account changes', () => {
    TestBed.inject(FeedbackService);
    account.set('A');
    TestBed.tick();
    account.set('B');
    TestBed.tick();
    expect(unreadRequests()).toHaveLength(2);
  });

  it('keeps the badge when the refresh fails (offline)', () => {
    const service = TestBed.inject(FeedbackService);
    account.set('A');
    TestBed.tick();
    unreadRequests()[0].reply.next({ feedbackUnreadCount: 1 });
    service.refreshUnreadCount();
    unreadRequests()[1].reply.error(new Error('offline'));
    expect(service.unreadCount()).toBe(1);
  });

  it('takes the count from the thread list too', () => {
    const service = TestBed.inject(FeedbackService);
    service.myThreads(20, 0).subscribe();
    const list = requests.find((r) => r.query.includes('myFeedbackThreads'))!;
    list.reply.next({
      myFeedbackThreads: {
        items: [],
        totalCount: 0,
        hasMore: false,
        unreadCount: 3,
        canWrite: true,
      },
    });
    expect(service.unreadCount()).toBe(3);
  });

  it('retries settings after a failed load', () => {
    const service = TestBed.inject(FeedbackService);
    service.ensureSettings();
    requests.find((r) => r.query.includes('feedbackSettings'))!.reply.error(new Error('offline'));
    expect(service.settings()).toBeNull();
    service.ensureSettings();
    expect(requests.filter((r) => r.query.includes('feedbackSettings'))).toHaveLength(2);
  });
});
