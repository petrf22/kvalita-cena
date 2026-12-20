import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { graphql } from '../models/generated';
import type { FeedbackThreadStatus, FeedbackThreadType } from '../models/generated/enums';
import type {
  AdminFeedbackBlocksQuery,
  AdminFeedbackThreadFieldsFragment,
  AdminFeedbackThreadsQuery,
  FeedbackRatingsQuery,
} from '../models/generated/graphql';
import { GraphQlService } from './graphql-service';

export type AdminFeedbackThreadPage = AdminFeedbackThreadsQuery['adminFeedbackThreads'];
export type AdminFeedbackThreadSummary = AdminFeedbackThreadPage['items'][number];
/** Vlákno pro správce — i s interními poznámkami, skrytými zprávami a blokací autora. */
export type AdminFeedbackThread = AdminFeedbackThreadFieldsFragment;
export type AdminFeedbackMessage = AdminFeedbackThread['messages'][number];
export type FeedbackRatingPage = FeedbackRatingsQuery['feedbackRatings'];
export type FeedbackRatingItem = FeedbackRatingPage['items'][number];
/** Platná blokace v přehledu — `id` je id blokace, ne účtu; autor jen pseudonymem. */
export type AdminFeedbackBlock = AdminFeedbackBlocksQuery['adminFeedbackBlocks'][number];

export const adminFeedbackThreadFieldsFragment = graphql(`
  fragment AdminFeedbackThreadFields on AdminFeedbackThread {
    id
    type
    subject
    status
    authorPseudonym
    createdAt
    lastActivityAt
    closedAt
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
      internal
      hidden
    }
    authorBlock {
      reason
      until
      createdAt
    }
  }
`);

/**
 * Administrace zpětné vazby (`/admin/feedback`) — jen správce (`Viewer.admin`, oddělené od
 * moderátora). Server autorizaci vynucuje sám (`FEEDBACK_REQUIRES_ADMIN`), appka podle role jen
 * zobrazuje. Autor vlákna je vidět jen pseudonymem (docs/soukromi.md, „Zpětná vazba") — e-mail,
 * handle ani `publicUid` sem nikdy nechodí, aby vlákno nešlo spojit s veřejnými příspěvky.
 * Mutace vracejí celé vlákno, stránka tak po akci nemusí detail načítat znovu.
 */
@Injectable({ providedIn: 'root' })
export class AdminFeedbackService {
  private readonly graphQl = inject(GraphQlService);

  threads(
    type: FeedbackThreadType | null,
    status: FeedbackThreadStatus | null,
    first: number,
    offset: number,
  ) {
    const document = graphql(`
      query AdminFeedbackThreads(
        $type: FeedbackThreadType
        $status: FeedbackThreadStatus
        $first: Int
        $offset: Int
      ) {
        adminFeedbackThreads(type: $type, status: $status, first: $first, offset: $offset) {
          items {
            id
            type
            subject
            status
            authorPseudonym
            createdAt
            lastActivityAt
            unreadCount
          }
          totalCount
          hasMore
          unreadTotal
        }
      }
    `);
    return this.graphQl
      .execute(document, { type, status, first, offset })
      .pipe(map((data) => data.adminFeedbackThreads));
  }

  /** Nepřečtené zprávy uživatelů napříč vlákny — odznak u odkazu na administraci. */
  unreadCount() {
    const document = graphql(`
      query AdminFeedbackUnreadCount {
        adminFeedbackUnreadCount
      }
    `);
    return this.graphQl.execute(document).pipe(map((data) => data.adminFeedbackUnreadCount));
  }

  /** Detail — otevření posune vlákno z NEW na READ. */
  thread(id: string) {
    const document = graphql(`
      query AdminFeedbackThread($id: ID!) {
        adminFeedbackThread(id: $id) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.adminFeedbackThread));
  }

  ratings(first: number, offset: number) {
    const document = graphql(`
      query FeedbackRatings($first: Int, $offset: Int) {
        feedbackRatings(first: $first, offset: $offset) {
          items {
            id
            value
            comment
            clientKind
            appVersion
            createdAt
          }
          totalCount
          hasMore
          upCount
          downCount
        }
      }
    `);
    return this.graphQl
      .execute(document, { first, offset })
      .pipe(map((data) => data.feedbackRatings));
  }

  /** Odpověď uživateli — vlákno přejde do ANSWERED. */
  reply(id: string, body: string) {
    const document = graphql(`
      mutation AdminReplyFeedback($id: ID!, $body: String!) {
        adminReplyFeedback(id: $id, body: $body) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, body })
      .pipe(map((data) => data.adminReplyFeedback));
  }

  /** Interní poznámka — uživatel ji nikdy neuvidí. */
  addNote(id: string, body: string) {
    const document = graphql(`
      mutation AdminAddFeedbackNote($id: ID!, $body: String!) {
        adminAddFeedbackNote(id: $id, body: $body) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, body })
      .pipe(map((data) => data.adminAddFeedbackNote));
  }

  setStatus(id: string, status: FeedbackThreadStatus) {
    const document = graphql(`
      mutation SetFeedbackThreadStatus($id: ID!, $status: FeedbackThreadStatus!) {
        setFeedbackThreadStatus(id: $id, status: $status) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, status })
      .pipe(map((data) => data.setFeedbackThreadStatus));
  }

  setMessageHidden(messageId: string, hidden: boolean) {
    const document = graphql(`
      mutation SetFeedbackMessageHidden($id: ID!, $hidden: Boolean!) {
        setFeedbackMessageHidden(id: $id, hidden: $hidden) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id: messageId, hidden })
      .pipe(map((data) => data.setFeedbackMessageHidden));
  }

  /** Zablokuje autorovi JEN funkci zpětné vazby, ne účet. `until: null` = bez konce. */
  blockUser(threadId: string, reason: string, until: string | null) {
    const document = graphql(`
      mutation BlockFeedbackUser($threadId: ID!, $reason: String!, $until: DateTime) {
        blockFeedbackUser(threadId: $threadId, reason: $reason, until: $until) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { threadId, reason, until })
      .pipe(map((data) => data.blockFeedbackUser));
  }

  unblockUser(threadId: string) {
    const document = graphql(`
      mutation UnblockFeedbackUser($threadId: ID!) {
        unblockFeedbackUser(threadId: $threadId) {
          ...AdminFeedbackThreadFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { threadId })
      .pipe(map((data) => data.unblockFeedbackUser));
  }

  /** Platné blokace — i těch autorů, kteří už žádné vlákno nemají (smazali ho, retence). */
  blocks() {
    const document = graphql(`
      query AdminFeedbackBlocks {
        adminFeedbackBlocks {
          id
          authorPseudonym
          reason
          until
          createdAt
        }
      }
    `);
    return this.graphQl.execute(document, {}).pipe(map((data) => data.adminFeedbackBlocks));
  }

  /** Zrušení blokace podle jejího id; `false` = už neexistuje (zrušená jinde nebo prošlá). */
  removeBlock(id: string) {
    const document = graphql(`
      mutation RemoveFeedbackBlock($id: ID!) {
        removeFeedbackBlock(id: $id)
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.removeFeedbackBlock));
  }
}
