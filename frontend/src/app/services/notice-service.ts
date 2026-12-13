import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { graphql } from '../models/generated';
import type { NoticeKind, NoticeSentiment } from '../models/generated/enums';
import { GraphQlService } from './graphql-service';

/**
 * Veřejné čtení upozornění ke zboží (docs/upozorneni.md, fáze 3) — seznam `/notices` a dotažení
 * textu upozornění k výsledku skenu EANu. Upozornění u detailu zboží a řádku účtenky chodí
 * s jejich vlastními dotazy (`ProductDetailFields.notices`, `ReceiptLineFields.notices`).
 * Moderátorský pohled (všechny stavy, nepotvrzené vazby) je v `ModerationService`.
 *
 * Nic tu nemá anonymní variantu: upozornění jsou veřejná, prošlý token (CLAUDE.md, „Pasti")
 * odpověď nezmění.
 */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private readonly graphQl = inject(GraphQlService);

  /** Aktivní upozornění, nejnovější první. Filtr druhu i sentimentu je volitelný. */
  productNotices(
    kind: NoticeKind | null,
    sentiment: NoticeSentiment | null,
    first = 20,
    offset = 0,
  ) {
    const document = graphql(`
      query ProductNotices(
        $kind: NoticeKind
        $sentiment: NoticeSentiment
        $first: Int
        $offset: Int
      ) {
        productNotices(kind: $kind, sentiment: $sentiment, first: $first, offset: $offset) {
          totalCount
          hasMore
          items {
            ...ProductNoticeFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { kind, sentiment, first, offset })
      .pipe(map((data) => data.productNotices));
  }

  /**
   * Upozornění jednoho zboží bez zbytku detailu — výsledek hledání podle EANu nese jen
   * `noticeBadge`, a když je HIGH (stažení z prodeje), hledání potřebuje i titulek.
   */
  noticesForProduct(id: string) {
    const document = graphql(`
      query NoticesForProduct($id: ID!) {
        product(id: $id) {
          id
          name
          notices {
            ...ProductNoticeFields
          }
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.product));
  }
}
