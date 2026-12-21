import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, tap, throwError } from 'rxjs';
import { GraphQlService } from './graphql-service';
import { graphql } from '../models/generated';
import type {
  CreateProductFromOffInput,
  CreateProductInput,
  PriceKind,
  ProductLookupByCodeQuery,
  ProductSort,
  SubmitObservationsInput,
  UpdateProductInput,
} from '../models/generated/graphql';
import { normalizeCode } from '../shared/gtin';

export interface SearchCriteria {
  query: string;
  storeId?: string | null;
  city?: string | null;
  /** VČETNĚ podstromu — vybraná "Mléčné výrobky" vrátí i Máslo a Sýry (schema.graphqls). */
  categoryId?: string | null;
  /** Nezadáno = server dosadí zemi přihlášeného uživatele, jinak app.i18n.default-country (docs/lokalizace.md). */
  country?: string | null;
  sort?: ProductSort;
  first?: number;
  offset?: number;
}

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly graphQl = inject(GraphQlService);

  /** Hledání s volitelným filtrem obchod/město a řazením — viz zadání a schema.graphqls. */
  searchProducts(criteria: SearchCriteria) {
    const document = graphql(`
      query SearchProducts(
        $query: String!
        $storeId: ID
        $city: String
        $categoryId: ID
        $country: String
        $sort: ProductSort
        $first: Int
        $offset: Int
      ) {
        searchProducts(
          query: $query
          storeId: $storeId
          city: $city
          categoryId: $categoryId
          country: $country
          sort: $sort
          first: $first
          offset: $offset
        ) {
          totalCount
          hasMore
          items {
            ...SearchItemFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, {
        query: criteria.query,
        storeId: criteria.storeId ?? null,
        city: criteria.city ?? null,
        categoryId: criteria.categoryId ?? null,
        country: criteria.country ?? null,
        sort: criteria.sort ?? 'REPORT_COUNT',
        first: criteria.first ?? 20,
        offset: criteria.offset ?? 0,
      })
      .pipe(map((data) => data.searchProducts));
  }

  /** Číselník obchodů/měst pro filtr hledání (jen ty, kde je skutečně nějaká cena). country viz searchProducts. */
  searchFacets(country?: string | null) {
    const document = graphql(`
      query SearchFacets($country: String) {
        searchFacets(country: $country) {
          cities
          stores {
            ...StoreFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { country: country ?? null })
      .pipe(map((data) => data.searchFacets));
  }

  /**
   * Plný detail produktu (karta produktu) — na rozdíl od searchProducts tahá i stats/quality/
   * externalLinks. Akce z letáků (`announcements`) jen tady, ne ve sdíleném ProductDetailFields:
   * ten vracejí i mutace (založení, úprava zboží), kde by se tahaly zbytečně.
   */
  getById(id: string) {
    const document = graphql(`
      query Product($id: ID!) {
        product(id: $id) {
          ...ProductDetailFields
          announcements {
            ...PriceAnnouncementFields
          }
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.product));
  }

  /**
   * Session cache nad `lookupByCode` — klíč je normalizovaný kód (`shared/gtin.ts`), hodnota
   * `shareReplay` observable, ať souběžné volání (price-entry i product-form se ptají nezávisle
   * na stejný kód) skončí jedním HTTP requestem. `OFF_UNAVAILABLE` (přechodný výpadek/rate limit)
   * a chybu appka necachuje, ať další pokus zkusí server znovu; evikce po založení zboží
   * (`invalidateLookup`), jinak by další sken stejného kódu ukázal zastaralý `OFF_CANDIDATE`
   * místo `EXISTING`. Backend má vlastní DB cache (7 dní), tahle šetří jen round-tripy klienta.
   */
  private readonly lookupCache = new Map<
    string,
    Observable<ProductLookupByCodeQuery['productLookupByCode']>
  >();

  /** Vyhledání ke skenu čárového kódu: nejdřív vlastní katalog, jinak editovatelný OFF kandidát. */
  lookupByCode(code: string) {
    const key = normalizeCode(code);
    const cached = this.lookupCache.get(key);
    if (cached) return cached;

    const document = graphql(`
      query ProductLookupByCode($code: String!) {
        productLookupByCode(code: $code) {
          status
          product {
            ...ProductDetailFields
          }
          candidate {
            code
            name
            # V jakém jazyce nabízený název doopravdy je — formulář podle toho upozorní,
            # že zboží zatím český název nemá (docs/lokalizace.md).
            nameLang
            names {
              lang
              name
              source
              editedByMe
            }
            brandName
            category {
              id
              name
              slug
              path
            }
            unitBase
            netContentValue
            netContentUom
            image {
              url
              thumbnailUrl
              kind
              lang
              attribution
            }
            images {
              url
              thumbnailUrl
              kind
              lang
              attribution
            }
            sourceUrl
            attribution
          }
        }
      }
    `);
    const result$ = this.graphQl.execute(document, { code }).pipe(
      map((data) => data.productLookupByCode),
      tap((result) => {
        if (result.status === 'OFF_UNAVAILABLE') this.lookupCache.delete(key);
      }),
      catchError((err: unknown) => {
        this.lookupCache.delete(key);
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.lookupCache.set(key, result$);
    return result$;
  }

  /** Zahodí cachovaný lookup po založení zboží, ať další sken/zadání stejného kódu vrátí `EXISTING`. */
  private invalidateLookup(code: string | null | undefined): void {
    if (!code) return;
    this.lookupCache.delete(normalizeCode(code));
  }

  /**
   * Nabídka zboží pro zápis ceny — s názvem podobné položky (nabídne existující druhovou
   * položku před založením nového, docs/reputace.md, "Zboží bez čárového kódu"), s prázdným
   * názvem a vybraným obchodem celá lokální nabídka té provozovny (procházení bez psaní).
   */
  suggestions(name: string, storeId: string | null = null, first = 10) {
    const document = graphql(`
      query ProductSuggestions($name: String, $storeId: ID, $first: Int) {
        productSuggestions(name: $name, storeId: $storeId, first: $first) {
          ...ProductSummaryFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { name, storeId, first })
      .pipe(map((data) => data.productSuggestions));
  }

  /**
   * Plochý seznam kategorií pro formulář nového zboží — `sortOrder` navíc oproti fragmentu
   * `ProductSummaryFields`, klient si z něj staví strom (`shared/category-tree.ts`).
   */
  categories() {
    const document = graphql(`
      query Categories {
        categories {
          id
          name
          slug
          path
          sortOrder
        }
      }
    `);
    return this.graphQl.execute(document).pipe(map((data) => data.categories));
  }

  /** Založení zboží — s naskenovaným EANem i bez něj (bezkódová druhová položka). Vyžaduje přihlášení. */
  createProduct(input: CreateProductInput) {
    const document = graphql(`
      mutation CreateProduct($input: CreateProductInput!) {
        createProduct(input: $input) {
          ...ProductDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(
      map((data) => data.createProduct),
      tap(() => this.invalidateLookup(input.code)),
    );
  }

  /**
   * Založení identity zboží nad potvrzeným OFF kandidátem (`productLookupByCode`, status
   * `OFF_CANDIDATE`) — na rozdíl od `createProduct` OFF hodnoty nekopíruje do `core.product`,
   * jen je potvrzuje/patchuje (`OffProductCatalogService` na backendu). Vyžaduje přihlášení.
   */
  createProductFromOff(input: CreateProductFromOffInput) {
    const document = graphql(`
      mutation CreateProductFromOff($input: CreateProductFromOffInput!) {
        createProductFromOff(input: $input) {
          ...ProductDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(
      map((data) => data.createProductFromOff),
      tap(() => this.invalidateLookup(input.code)),
    );
  }

  /**
   * Úprava existujícího zboží jako patch nad core.product_user_edit — globální řádek se
   * nemění, úpravu vidí jen autor (docs/datovy-model.md, "Uživatelská vrstva nad globálními
   * daty"). Vyžaduje přihlášení.
   */
  updateProduct(id: string, input: UpdateProductInput) {
    const document = graphql(`
      mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {
        updateProduct(id: $id, input: $input) {
          ...ProductDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id, input }).pipe(map((data) => data.updateProduct));
  }

  /**
   * Dopárování „zboží z účtenky" (`createdVia: RECEIPT`) na skutečné zboží. Vlastní ceny se
   * přesunou hned; cizí až po `votesRequired` souhlasných hlasech různých lidí — `merged` řekne,
   * jestli se zboží sloučilo celé (docs/reputace.md, „Zboží z účtenky"). Vyžaduje přihlášení.
   */
  rematchReceiptItem(productId: string, targetId: string) {
    const document = graphql(`
      mutation RematchReceiptItem($productId: ID!, $targetId: ID!) {
        rematchReceiptItem(productId: $productId, targetId: $targetId) {
          product {
            id
            name
          }
          merged
          votes
          votesRequired
        }
      }
    `);
    return this.graphQl.execute(document, { productId, targetId }).pipe(
      map((data) => data.rematchReceiptItem),
      // Sloučení přesune EAN zboží z účtenky na cíl (ProductMergeService.mergeCodes) — sken toho
      // kódu by jinak z cache vrátil sloučený zbytek. Které kódy to byly, klient neví, proto celá.
      tap((result) => {
        if (result.merged) this.lookupCache.clear();
      }),
    );
  }

  /** Nahlášení zboží jako podezřelého/nesmyslného — hlasuje se o faktu, ne o člověku (docs/reputace.md). */
  flagProduct(id: string, reason?: string) {
    const document = graphql(`
      mutation FlagProduct($recordId: ID!, $reason: String) {
        flagRecord(recordType: PRODUCT, recordId: $recordId, reason: $reason) {
          flagCount
          hidden
        }
      }
    `);
    return this.graphQl
      .execute(document, { recordId: id, reason: reason ?? null })
      .pipe(map((data) => data.flagRecord));
  }

  /** Nahlášení TEXTU recenze jako podezřelého/urážlivého — hlasuje se o textu, ne o autorovi (docs/reputace.md). */
  flagReview(reviewId: string, reason?: string) {
    const document = graphql(`
      mutation FlagReview($recordId: ID!, $reason: String) {
        flagRecord(recordType: REVIEW, recordId: $recordId, reason: $reason) {
          flagCount
          hidden
        }
      }
    `);
    return this.graphQl
      .execute(document, { recordId: reviewId, reason: reason ?? null })
      .pipe(map((data) => data.flagRecord));
  }

  /** Denní řada z agg.price_daily pro graf vývoje ceny — NIKDY ze syrových observací. */
  priceHistory(productId: string, priceKind: PriceKind = 'REGULAR', days = 90) {
    const document = graphql(`
      query PriceHistory($productId: ID!, $priceKind: PriceKind, $days: Int) {
        priceHistory(productId: $productId, priceKind: $priceKind, days: $days) {
          priceKind
          days
          currency
          displayCurrency
          rateAttribution
          store {
            ...StoreFields
          }
          points {
            day
            priceAmount
            unitPrice
            nObs
            storeCount
            convertedUnitPrice
            convertedPriceAmount
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { productId, priceKind, days })
      .pipe(map((data) => data.priceHistory));
  }

  /** Hvězdičky 1–5 (5 nejlepší) — vyžaduje přihlášení, jinak GraphQL UNAUTHORIZED. */
  rateProduct(productId: string, stars: number) {
    const document = graphql(`
      mutation RateProduct($productId: ID!, $stars: Int!) {
        rateProduct(productId: $productId, stars: $stars) {
          average
          count
        }
      }
    `);
    return this.graphQl
      .execute(document, { productId, stars })
      .pipe(map((data) => data.rateProduct));
  }

  /**
   * Recenze pod zbožím — anonym dostane `loginRequired: true` a prázdné `items`, ale skutečný
   * `totalCount` (docs/reputace.md, T1: texty recenzí vidí jen přihlášený).
   */
  productReviews(productId: string, first = 20, offset = 0) {
    const document = graphql(`
      query ProductReviews($productId: ID!, $first: Int, $offset: Int) {
        productReviews(productId: $productId, first: $first, offset: $offset) {
          totalCount
          hasMore
          loginRequired
          items {
            ...ProductReviewFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { productId, first, offset })
      .pipe(map((data) => data.productReviews));
  }

  /** Text vyžaduje existující hvězdičkové hodnocení (REVIEW_REQUIRES_RATING) — zapsat je nejdřív rateProduct. */
  saveProductReviewText(productId: string, text: string) {
    const document = graphql(`
      mutation SaveProductReviewText($productId: ID!, $text: String!) {
        saveProductReviewText(productId: $productId, text: $text) {
          stars
          text
          updatedAt
        }
      }
    `);
    return this.graphQl
      .execute(document, { productId, text })
      .pipe(map((data) => data.saveProductReviewText));
  }

  /** Smazání textu — hvězdičky zůstávají beze změny. */
  deleteProductReviewText(productId: string) {
    const document = graphql(`
      mutation DeleteProductReviewText($productId: ID!) {
        deleteProductReviewText(productId: $productId) {
          stars
          text
          updatedAt
        }
      }
    `);
    return this.graphQl
      .execute(document, { productId })
      .pipe(map((data) => data.deleteProductReviewText));
  }

  /** Víc cen z jedné cenovky (běžná + klubová + …) jedním voláním — kolize jediného druhu shodí celou dávku. */
  submitObservations(input: SubmitObservationsInput) {
    const document = graphql(`
      mutation SubmitObservations($input: SubmitObservationsInput!) {
        submitObservations(input: $input) {
          id
          priceAmount
          currency
          unitPrice
          priceKind
          quantityBasis
          promoValidFrom
          promoValidTo
          observedAt
          status
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(map((data) => data.submitObservations));
  }
}
