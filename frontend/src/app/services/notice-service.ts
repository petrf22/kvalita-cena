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
 * Veřejné dotazy nemají anonymní variantu: upozornění jsou veřejná, prošlý token (CLAUDE.md,
 * „Pasti") odpověď nezmění. Výjimkou je `myNoticeMatches` — anonymovi vrací chybu UNAUTHORIZED (ne prázdný seznam), takže
 * prošlý token zachytí reaktivní obnova a „nic nového" se nespočítá z anonymní odpovědi.
 */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private readonly graphQl = inject(GraphQlService);

  /**
   * Aktivní upozornění, nejnovější první. Filtr druhu i sentimentu je volitelný; `countries`
   * (země zdroje) a `categories` (slugy kořenových kategorií, `OTHER`) jsou nastavení
   * uživatele z `NoticeFeedService` — `null` = bez filtru.
   */
  productNotices(
    kind: NoticeKind | null,
    sentiment: NoticeSentiment | null,
    first = 20,
    offset = 0,
    countries: readonly string[] | null = null,
    categories: readonly string[] | null = null,
  ) {
    const document = graphql(`
      query ProductNotices(
        $kind: NoticeKind
        $sentiment: NoticeSentiment
        $countries: [String!]
        $categories: [String!]
        $first: Int
        $offset: Int
      ) {
        productNotices(
          kind: $kind
          sentiment: $sentiment
          countries: $countries
          categories: $categories
          first: $first
          offset: $offset
        ) {
          totalCount
          hasMore
          items {
            ...ProductNoticeFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, {
        kind,
        sentiment,
        countries: countries ? [...countries] : null,
        categories: categories ? [...categories] : null,
        first,
        offset,
      })
      .pipe(map((data) => data.productNotices));
  }

  /**
   * Upozornění ke zboží přihlášeného uživatele (z jeho cen a potvrzených řádků účtenek) —
   * server je počítá na vyžádání a nikam neukládá (docs/soukromi.md). Země zdroje se tu
   * záměrně nefiltruje: nález z jiné země se týká stejného EANu.
   *
   * Anonym dostane prázdný seznam. Prošlý access token by request odbavil jako anonymní
   * (CLAUDE.md, „Pasti"), proto token vždy obnoví `GraphQlService` přes
   * `AuthService.validAccessToken` — a volající se ptá jen přihlášeného.
   */
  myNoticeMatches(categories: readonly string[] | null) {
    const document = graphql(`
      query MyNoticeMatches($categories: [String!]) {
        myNoticeMatches(categories: $categories) {
          matchedAt
          notice {
            ...ProductNoticeFields
          }
          product {
            id
            name
            photos {
              id
              thumbnailUrl
            }
            externalImage {
              thumbnailUrl
              attribution
            }
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { categories: categories ? [...categories] : null })
      .pipe(map((data) => data.myNoticeMatches));
  }

  /** Jen id a čas shody — na odznak s počtem nových upozornění v menu. */
  newNoticeMatches(since: string | null, categories: readonly string[] | null) {
    const document = graphql(`
      query NewNoticeMatches($since: DateTime, $categories: [String!]) {
        myNoticeMatches(since: $since, categories: $categories) {
          matchedAt
          notice {
            id
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { since, categories: categories ? [...categories] : null })
      .pipe(map((data) => data.myNoticeMatches));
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
