import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, shareReplay, throwError } from 'rxjs';
import { graphql } from '../models/generated';
import type { LeafletItemStatus, LeafletStatus } from '../models/generated/enums';
import type {
  LeafletHeaderInput,
  LeafletItemInput,
  LeafletSettingsQuery,
} from '../models/generated/graphql';
import { GraphQlService } from './graphql-service';

/** Řádek seznamu letáků v moderaci — počty položek spočítal server. */
export const leafletSummaryFieldsFragment = graphql(`
  fragment LeafletSummaryFields on LeafletSummary {
    id
    chain {
      id
      name
      chainType
      country
    }
    title
    validFrom
    validTo
    status
    pageCount
    itemCount
    pendingCount
    approvedCount
    sourceName
    originalName
    createdAt
    lastError
  }
`);

/**
 * Položka letáku k moderaci. U zboží kandidátů a zvoleného zboží je navíc `netContentUom`
 * (`ProductSummaryFields` nese jen číslo) — moderátor pozná variantu podle „500 g" vedle názvu.
 */
export const leafletItemFieldsFragment = graphql(`
  fragment LeafletItemFields on LeafletItem {
    id
    pageNo
    seq
    bbox {
      x
      y
      w
      h
    }
    rawText
    name
    brand
    netContentValue
    netContentUom
    variableWeight
    quantityBasis
    priceAmount
    regularPrice
    priceKind
    multibuyQty
    multibuyTotal
    validFrom
    validTo
    confidence
    candidates {
      score
      product {
        ...ProductSummaryFields
        netContentUom
      }
    }
    product {
      ...ProductSummaryFields
      netContentUom
    }
    createProduct
    category {
      id
      name
    }
    status
    announcementId
  }
`);

export const leafletDetailFieldsFragment = graphql(`
  fragment LeafletDetailFields on LeafletDetail {
    id
    chain {
      id
      name
      chainType
      country
    }
    country
    title
    validFrom
    validTo
    status
    currency
    pages {
      pageNo
      width
      height
      url
    }
    items {
      ...LeafletItemFields
    }
    sourceName
    originalName
    originalUrl
    createdAt
    processedAt
    rejectReason
    lastError
    attempts
  }
`);

/** Odpověď REST `POST /api/leaflets` (`LeafletService.RegisterResult`). */
export interface LeafletUploadResponse {
  /** Server ho posílá jako číslo; `LeafletUpload` ho převádí na text jako ostatní id v appce. */
  id: string;
  /** false = stejný soubor (sha256) už v appce je — vrátil se existující leták. */
  created: boolean;
  status: LeafletStatus;
}

export type LeafletSettings = LeafletSettingsQuery['leafletSettings'];

/**
 * Moderace akčních letáků (docs/letaky.md, „Moderace") — seznam, detail, úpravy položek,
 * schválení a ruční nahrání. Všechno jen pro moderátora; server roli vynucuje sám
 * (`MODERATION_REQUIRES_ROLE`), appka podle `Viewer.moderator` jen řídí zobrazení.
 *
 * Stránky letáku jsou autorské dílo obchodu: `GET /api/leaflets/{id}/pages/{n}` je jen pro
 * moderátora (`private, no-store`), takže `<img src>` na cestu napřímo nejde — obrázek se
 * stáhne přes HttpClient (Bearer přidá `tokenInterceptor` po `AuthService.validAccessToken`)
 * a ukáže přes object URL, stejně jako obrázky účtenek.
 */
@Injectable({ providedIn: 'root' })
export class LeafletService {
  private readonly graphQl = inject(GraphQlService);
  private readonly http = inject(HttpClient);

  /** Nastavení `app.leaflet.*` se za běhu nemění — jeden dotaz na session, chyba se necachuje. */
  private settings$: Observable<LeafletSettings> | null = null;

  list(status: LeafletStatus | null, first: number, offset: number) {
    const document = graphql(`
      query ModerationLeaflets($status: LeafletStatus, $first: Int, $offset: Int) {
        moderationLeaflets(status: $status, first: $first, offset: $offset) {
          totalCount
          items {
            ...LeafletSummaryFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { status, first, offset })
      .pipe(map((data) => data.moderationLeaflets));
  }

  detail(id: string) {
    const document = graphql(`
      query ModerationLeaflet($id: ID!) {
        moderationLeaflet(id: $id) {
          ...LeafletDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.moderationLeaflet));
  }

  settings(): Observable<LeafletSettings> {
    if (!this.settings$) {
      const document = graphql(`
        query LeafletSettings {
          leafletSettings {
            bulkApproveMinConfidence
            maxFileMb
          }
        }
      `);
      this.settings$ = this.graphQl.execute(document).pipe(
        map((data) => data.leafletSettings),
        catchError((err: unknown) => {
          this.settings$ = null;
          return throwError(() => err);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.settings$;
  }

  updateHeader(id: string, input: LeafletHeaderInput) {
    const document = graphql(`
      mutation UpdateLeafletHeader($id: ID!, $input: LeafletHeaderInput!) {
        updateLeafletHeader(id: $id, input: $input) {
          ...LeafletDetailFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, input })
      .pipe(map((data) => data.updateLeafletHeader));
  }

  /** Klient posílá vždy všechna pole položky (`buildLeafletItemInput`), server nic nedoplňuje. */
  updateItem(id: string, input: LeafletItemInput) {
    const document = graphql(`
      mutation UpdateLeafletItem($id: ID!, $input: LeafletItemInput!) {
        updateLeafletItem(id: $id, input: $input) {
          ...LeafletItemFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, input })
      .pipe(map((data) => data.updateLeafletItem));
  }

  addItem(leafletId: string, input: LeafletItemInput) {
    const document = graphql(`
      mutation AddLeafletItem($leafletId: ID!, $input: LeafletItemInput!) {
        addLeafletItem(leafletId: $leafletId, input: $input) {
          ...LeafletItemFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { leafletId, input })
      .pipe(map((data) => data.addLeafletItem));
  }

  setItemsStatus(ids: string[], status: LeafletItemStatus) {
    const document = graphql(`
      mutation SetLeafletItemsStatus($ids: [ID!]!, $status: LeafletItemStatus!) {
        setLeafletItemsStatus(ids: $ids, status: $status) {
          ...LeafletItemFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { ids, status })
      .pipe(map((data) => data.setLeafletItemsStatus));
  }

  approve(id: string) {
    const document = graphql(`
      mutation ApproveLeaflet($id: ID!) {
        approveLeaflet(id: $id) {
          ...LeafletDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.approveLeaflet));
  }

  reject(id: string, reason: string) {
    const document = graphql(`
      mutation RejectLeaflet($id: ID!, $reason: String!) {
        rejectLeaflet(id: $id, reason: $reason) {
          ...LeafletDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id, reason }).pipe(map((data) => data.rejectLeaflet));
  }

  /** Úpravy položek se zahodí — leták se rozpozná znovu od začátku. */
  requeue(id: string) {
    const document = graphql(`
      mutation RequeueLeaflet($id: ID!) {
        requeueLeaflet(id: $id) {
          ...LeafletDetailFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.requeueLeaflet));
  }

  withdrawAnnouncement(id: string, reason: string) {
    const document = graphql(`
      mutation WithdrawPriceAnnouncement($id: ID!, $reason: String!) {
        withdrawPriceAnnouncement(id: $id, reason: $reason)
      }
    `);
    return this.graphQl
      .execute(document, { id, reason })
      .pipe(map((data) => data.withdrawPriceAnnouncement));
  }

  /**
   * Ruční nahrání moderátorem (`POST /api/leaflets`, multipart `file` + volitelně `chainId`).
   * Typ souboru server pozná podle obsahu, ne podle přípony. Události průběhu jdou ven — leták
   * má klidně desítky MB.
   */
  upload(
    file: File,
    chainId: string | null,
    country: string,
  ): Observable<HttpEvent<LeafletUploadResponse>> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    // I bez řetězce: agent ho pak hledá v téhle zemi a určí se podle ní měna.
    formData.append('country', country);
    if (chainId) formData.append('chainId', chainId);
    return this.http.post<LeafletUploadResponse>('/api/leaflets', formData, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /**
   * Hledání zboží v katalogu pro položku letáku — stejný dotaz jako nabídka zboží jinde
   * (`productSuggestions`), jen s jednotkou gramáže navíc, ať jde poznat varianta.
   */
  productSuggestions(name: string, first: number) {
    const document = graphql(`
      query LeafletProductSuggestions($name: String, $first: Int) {
        productSuggestions(name: $name, first: $first) {
          ...ProductSummaryFields
          netContentUom
        }
      }
    `);
    return this.graphQl
      .execute(document, { name, first })
      .pipe(map((data) => data.productSuggestions));
  }

  /** Obrázek stránky jako Blob; volající z něj udělá object URL a po sobě ho uvolní. */
  pageImage(url: string): Observable<Blob> {
    return this.http.get(url, { responseType: 'blob' });
  }
}
