import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription, map, shareReplay, tap } from 'rxjs';
import { graphql } from '../models/generated';
import type {
  CreateFeedbackThreadInput,
  FeedbackRatingValue,
  FeedbackSettingsQuery,
  FeedbackThreadDetailFieldsFragment,
  MyFeedbackThreadsQuery,
} from '../models/generated/graphql';
import { APP_VERSION } from '../version';
import { AuthService } from './auth-service';
import { GraphQlService } from './graphql-service';

/** Veřejná konfigurace zpětné vazby — limity formuláře, odkaz na GitHub a prahy výzvy. */
export type FeedbackSettings = FeedbackSettingsQuery['feedbackSettings'];
/** Stránka vlastních vláken; `canWrite: false` = funkce je uživateli zablokovaná. */
export type FeedbackThreadPage = MyFeedbackThreadsQuery['myFeedbackThreads'];
export type FeedbackThreadSummary = FeedbackThreadPage['items'][number];
/** Vlastní vlákno, jak ho vidí autor — bez interních poznámek a skrytých zpráv. */
export type FeedbackThreadDetail = FeedbackThreadDetailFieldsFragment;
export type FeedbackMessage = FeedbackThreadDetail['messages'][number];

export const feedbackThreadDetailFieldsFragment = graphql(`
  fragment FeedbackThreadDetailFields on FeedbackThreadDetail {
    id
    type
    subject
    status
    createdAt
    lastActivityAt
    techInfo {
      appVersion
      platform
      os
      locale
    }
    messages {
      id
      authorKind
      body
      createdAt
    }
    canReply
  }
`);

/**
 * Zpětná vazba jako soukromá vlákna uživatel ↔ správce (docs/soukromi.md, „Zpětná vazba") —
 * jen pro přihlášené, kromě `feedbackSettings` a anonymního hodnocení 👍/👎 z nenápadné výzvy
 * (`submitRating`). Klient appky ani IP server neukládá; technické údaje posílá klient jen se
 * souhlasem uživatele (`techInfo: null` = odškrtnuto).
 *
 * Drží i počet nepřečtených odpovědí správce pro odznak v patičce a u Nastavení
 * (`feedbackUnreadCount`). Web nemá push, takže se ptá při přihlášení (i přepnutí účtu), při
 * návratu do záložky a po každé akci, která počet mění — stejně jako odznak účtenek
 * (`ReceiptService.refreshSummary`). Anonym dostane od serveru 0, proto se bez přihlášení
 * vůbec neptá: prošlý token by jinak odznak tiše vynuloval (kořenový CLAUDE.md, „Prošlý access
 * token") — `GraphQlService` token předem obnoví přes `AuthService.validAccessToken`.
 */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly graphQl = inject(GraphQlService);
  private readonly auth = inject(AuthService);

  private readonly unreadCountSignal = signal(0);
  private readonly settingsSignal = signal<FeedbackSettings | null>(null);
  /** Nepřečtené odpovědi správce napříč vlastními vlákny (odznak). */
  readonly unreadCount = this.unreadCountSignal.asReadonly();
  /** Konfigurace ze serveru — `null`, dokud nedorazila (offline: volající má vlastní výchozí). */
  readonly settings = this.settingsSignal.asReadonly();

  private unreadSubscription: Subscription | null = null;
  private settingsRequest: Observable<FeedbackSettings> | null = null;

  constructor() {
    effect(() => {
      const account = this.auth.accountUid();
      untracked(() => {
        if (account !== null) {
          this.refreshUnreadCount();
        } else {
          this.unreadSubscription?.unsubscribe();
          this.unreadCountSignal.set(0);
        }
      });
    });
    if (typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') this.refreshUnreadCount();
      };
      document.addEventListener('visibilitychange', onVisible);
      inject(DestroyRef).onDestroy(() => {
        document.removeEventListener('visibilitychange', onVisible);
        this.unreadSubscription?.unsubscribe();
      });
    }
  }

  /** Obnoví odznak; chyba (offline, odhlášení) se tiše přejde — odznak je jen nápověda. */
  refreshUnreadCount(): void {
    if (!this.auth.isLoggedIn()) return;
    const document = graphql(`
      query FeedbackUnreadCount {
        feedbackUnreadCount
      }
    `);
    this.unreadSubscription?.unsubscribe();
    this.unreadSubscription = this.graphQl.execute(document).subscribe({
      next: (data) => this.unreadCountSignal.set(data.feedbackUnreadCount),
      error: () => {},
    });
  }

  /**
   * Konfigurace zpětné vazby — stáhne se jednou za běh appky a sdílí se mezi stránkou
   * a nenápadnou výzvou. Neúspěch se necachuje, další volání to zkusí znovu.
   */
  loadSettings(): Observable<FeedbackSettings> {
    if (!this.settingsRequest) {
      const document = graphql(`
        query FeedbackSettings {
          feedbackSettings {
            githubIssuesUrl
            minSubjectLength
            maxSubjectLength
            maxBodyLength
            maxRatingCommentLength
            promptAfterUses
            promptAfterDays
            promptSnoozeDays
            promptMaxDismissals
          }
        }
      `);
      this.settingsRequest = this.graphQl.execute(document).pipe(
        map((data) => data.feedbackSettings),
        tap({
          next: (settings) => this.settingsSignal.set(settings),
          error: () => (this.settingsRequest = null),
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.settingsRequest;
  }

  /** {@link loadSettings} bez zájmu o výsledek — chyba se přejde, `settings` zůstane `null`. */
  ensureSettings(): void {
    this.loadSettings().subscribe({ error: () => {} });
  }

  myThreads(first: number, offset: number) {
    const document = graphql(`
      query MyFeedbackThreads($first: Int, $offset: Int) {
        myFeedbackThreads(first: $first, offset: $offset) {
          items {
            id
            type
            subject
            status
            createdAt
            lastActivityAt
            unreadCount
          }
          totalCount
          hasMore
          unreadCount
          canWrite
        }
      }
    `);
    return this.graphQl.execute(document, { first, offset }).pipe(
      map((data) => data.myFeedbackThreads),
      tap((page) => this.unreadCountSignal.set(page.unreadCount)),
    );
  }

  /** Detail vlastního vlákna — server ho otevřením označí za přečtené, proto obnova odznaku. */
  myThread(id: string) {
    const document = graphql(`
      query MyFeedbackThread($id: ID!) {
        myFeedbackThread(id: $id) {
          ...FeedbackThreadDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(
      map((data) => data.myFeedbackThread),
      tap(() => this.refreshUnreadCount()),
    );
  }

  createThread(input: CreateFeedbackThreadInput) {
    const document = graphql(`
      mutation CreateFeedbackThread($input: CreateFeedbackThreadInput!) {
        createFeedbackThread(input: $input) {
          ...FeedbackThreadDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(map((data) => data.createFeedbackThread));
  }

  reply(id: string, body: string) {
    const document = graphql(`
      mutation ReplyFeedbackThread($id: ID!, $body: String!) {
        replyFeedbackThread(id: $id, body: $body) {
          ...FeedbackThreadDetailFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, body })
      .pipe(map((data) => data.replyFeedbackThread));
  }

  /** Skutečné smazání i se zprávami — smazané vlákno mohlo nést nepřečtenou odpověď. */
  deleteThread(id: string) {
    const document = graphql(`
      mutation DeleteFeedbackThread($id: ID!) {
        deleteFeedbackThread(id: $id)
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(
      map((data) => data.deleteFeedbackThread),
      tap(() => this.refreshUnreadCount()),
    );
  }

  /** Anonymní 👍/👎 z nenápadné výzvy — funguje i bez přihlášení, server ho k účtu neváže. */
  submitRating(value: FeedbackRatingValue, comment: string | null) {
    const document = graphql(`
      mutation SubmitFeedbackRating(
        $value: FeedbackRatingValue!
        $comment: String
        $appVersion: String
      ) {
        submitFeedbackRating(value: $value, comment: $comment, appVersion: $appVersion)
      }
    `);
    return this.graphQl
      .execute(document, { value, comment, appVersion: APP_VERSION })
      .pipe(map((data) => data.submitFeedbackRating));
  }
}
