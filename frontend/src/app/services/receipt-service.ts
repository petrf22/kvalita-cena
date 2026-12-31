import { HttpClient, HttpEvent } from '@angular/common/http';
import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { graphql } from '../models/generated';
import type { ReceiptListFilter } from '../models/generated/enums';
import type { ElectronicReceiptInput } from '../models/generated/graphql';
import { AuthService } from './auth-service';
import { CountryService } from './country-service';
import { GraphQlService } from './graphql-service';

/** Pole účtenky pro řádek seznamu — bez řádků a obrázků, ty potřebuje jen detail. */
export const receiptListFieldsFragment = graphql(`
  fragment ReceiptListFields on Receipt {
    id
    origin
    processingStatus
    reviewStatus
    createdAt
    processedAt
    purchasedAt
    storeNameRaw
    totalAmount
    currency
    # Kurz ke dni nákupu pro částku v závorce — jen zobrazení (FormatService.moneyWithConversion).
    conversion(country: $country) {
      currency
      rate
      rateDate
    }
    store {
      ...StoreFields
    }
    unseen
    imagesDeletedAt
    lineCounts {
      total
      unmatched
      suggested
      matched
      ignored
    }
  }
`);

export const receiptLineFieldsFragment = graphql(`
  fragment ReceiptLineFields on ReceiptLine {
    id
    lineNo
    labelRaw
    labelDisplay
    internalCode
    quantity
    quantityUnit
    unitPrice
    lineTotal
    discountAmount
    priceKind
    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.
    discountPriceKind
    status
    matchSource
    product {
      ...ProductSummaryFields
    }
    observationId
    confirmed
    skipReason
    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.
    nonProduct
    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.
    suspicious
    offCandidate {
      code
      name
      nameLang
      brandName
      netContentValue
      netContentUom
      image {
        url
        thumbnailUrl
        kind
        lang
        attribution
      }
      sourceUrl
      attribution
    }
    # Upozornění, která se týkají TOHOTO nákupu — server je filtruje podle data nákupu
    # a řetězce účtenky (docs/upozorneni.md, „Vazby"), klient nic nefiltruje. Ikonka řádku
    # se proto bere odsud, ne z product.noticeBadge (ten neví nic o tomhle nákupu).
    notices {
      ...ProductNoticeFields
    }
  }
`);

export const receiptDetailFieldsFragment = graphql(`
  fragment ReceiptDetailFields on Receipt {
    ...ReceiptListFields
    storeAddressRaw
    storeIcoRaw
    storeCountryRaw
    printedCurrency
    storeCurrency
    # Kontrolní součet workeru — řídí jen upozornění nad seznamem řádků (receipt-status.ts, sumCheck).
    sumStatus
    computedTotal
    loyaltyCardUsed
    suggestedStore {
      ...StoreFields
    }
    imagePaths
    lines {
      ...ReceiptLineFields
    }
  }
`);

/** Odpověď REST `POST /api/receipts` (ReceiptController.UploadResponse). */
export interface ReceiptUploadResponse {
  id: string;
}

export interface ReceiptUploadRequest {
  /** Části účtenky shora dolů, už zamaskované a vypálené do JPEG (`receipt-mask.ts`). */
  parts: Blob[];
  consentVersion: number;
  archiveConsent: boolean;
  capturedAt: string | null;
}

/**
 * Účtenky (docs/soukromi.md, „Účtenky") — vidí je výhradně vlastník, takže všechno tady
 * vyžaduje přihlášení. Nahrání jde přes REST multipart (GraphQL multipart v projektu není,
 * stejně jako u `MediaService`), párování přes GraphQL. `tokenInterceptor` přidá Bearer
 * i k REST voláním a token předem obnoví (`AuthService.validAccessToken`) — prošlý token by
 * jinak GraphQL odbavil jako anonymní request a `receipt(id)` by vrátil `null`, jako by účtenka
 * neexistovala.
 *
 * Drží i počet účtenek s novinkou pro odznak v menu (`receiptSummary.unseenCount`). Web nemá
 * push ani WorkManager jako mobil, takže se ptá při přihlášení, při návratu do záložky a po
 * každé akci, která počet mění.
 */
@Injectable({ providedIn: 'root' })
export class ReceiptService {
  private readonly http = inject(HttpClient);
  private readonly graphQl = inject(GraphQlService);
  private readonly auth = inject(AuthService);
  /** Země z Nastavení — do její měny server přepočítá částky účtenky, když není zobrazovací. */
  private readonly country = inject(CountryService).country;

  private readonly unseenCountSignal = signal(0);
  private readonly consentVersionSignal = signal<number | null>(null);
  readonly unseenCount = this.unseenCountSignal.asReadonly();
  /** Aktuální verze textu souhlasu ze serveru — `null`, dokud ji appka nezná. */
  readonly consentVersion = this.consentVersionSignal.asReadonly();

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.refreshSummary();
      } else {
        this.unseenCountSignal.set(0);
      }
    });
    if (typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') this.refreshSummary();
      };
      document.addEventListener('visibilitychange', onVisible);
      inject(DestroyRef).onDestroy(() =>
        document.removeEventListener('visibilitychange', onVisible),
      );
    }
  }

  /** Obnoví odznak; chyba (offline, odhlášení) se tiše přejde — odznak je jen nápověda. */
  refreshSummary(): void {
    if (!this.auth.isLoggedIn()) return;
    this.summary().subscribe({ error: () => {} });
  }

  summary() {
    const document = graphql(`
      query ReceiptSummary {
        receiptSummary {
          unseenCount
          consentVersion
        }
      }
    `);
    return this.graphQl.execute(document).pipe(
      map((data) => data.receiptSummary),
      tap((summary) => {
        this.unseenCountSignal.set(summary.unseenCount);
        this.consentVersionSignal.set(summary.consentVersion);
      }),
    );
  }

  /**
   * Stránka vlastních účtenek v jedné skupině stavu. `totalCount` platí pro zvolený filtr,
   * `filterCounts` nese počty všech skupin — štítky filtru i výchozí volbu
   * (`initialReceiptFilter` v receipt-status.ts) tak obslouží jeden dotaz.
   */
  myReceipts(first: number, offset: number, filter: ReceiptListFilter) {
    const document = graphql(`
      query MyReceipts($first: Int, $offset: Int, $filter: ReceiptListFilter, $country: String) {
        myReceipts(first: $first, offset: $offset, filter: $filter) {
          items {
            ...ReceiptListFields
          }
          totalCount
          hasMore
          filterCounts {
            all
            toReview
            processing
            done
            failed
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { first, offset, filter, country: this.country() })
      .pipe(map((data) => data.myReceipts));
  }

  /** Cizí i neexistující účtenka je `null` (server existenci neprozrazuje). */
  receipt(id: string) {
    const document = graphql(`
      query Receipt($id: ID!, $country: String) {
        receipt(id: $id) {
          ...ReceiptDetailFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, country: this.country() })
      .pipe(map((data) => data.receipt));
  }

  /** Bez `query` hledá server podle textu z účtenky v rozsahu obchodu účtenky. */
  lineSuggestions(lineId: string, query: string | null, first = 10) {
    const document = graphql(`
      query ReceiptLineSuggestions($lineId: ID!, $query: String, $first: Int) {
        receiptLineSuggestions(lineId: $lineId, query: $query, first: $first) {
          ...ProductSummaryFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { lineId, query, first })
      .pipe(map((data) => data.receiptLineSuggestions));
  }

  /**
   * Předvyplnění formuláře nového zboží z řádku účtenky — kategorie a gramáž z řádku,
   * z podobného zboží v katalogu, nebo z návrhu lokálního modelu (docs/ai.md, „Návrh kategorie
   * a jednotky"). Open Food Facts si formulář dotahuje sám podle kódu.
   */
  lineProductDefaults(lineId: string) {
    const document = graphql(`
      query ReceiptLineProductDefaults($lineId: ID!) {
        receiptLineProductDefaults(lineId: $lineId) {
          name
          code
          category {
            id
          }
          categorySource
          netContentValue
          netContentUom
          isVariableWeight
          netContentSource
        }
      }
    `);
    return this.graphQl
      .execute(document, { lineId })
      .pipe(map((data) => data.receiptLineProductDefaults));
  }

  /**
   * Elektronická účtenka přečtená v prohlížeči — odchází jen to, co je v `input`, soubor nikdy
   * (docs/soukromi.md, „Elektronická účtenka"). Vrací id účtenky, u téhož souboru původní.
   */
  submitElectronic(input: ElectronicReceiptInput) {
    const document = graphql(`
      mutation SubmitElectronicReceipt($input: ElectronicReceiptInput!) {
        submitElectronicReceipt(input: $input) {
          id
        }
      }
    `);
    return this.graphQl
      .execute(document, { input })
      .pipe(map((data) => data.submitElectronicReceipt.id));
  }

  /** Změna obchodu na serveru znovu spustí strojové párování řádků (jiný řetězec = jiné zkratky). */
  updateHeader(id: string, storeId: string | null, purchasedAt: string | null) {
    const document = graphql(`
      mutation UpdateReceiptHeader(
        $id: ID!
        $storeId: ID
        $purchasedAt: DateTime
        $country: String
      ) {
        updateReceiptHeader(id: $id, storeId: $storeId, purchasedAt: $purchasedAt) {
          ...ReceiptDetailFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, storeId, purchasedAt, country: this.country() })
      .pipe(map((data) => data.updateReceiptHeader));
  }

  /**
   * Nakoupeno s kartou obchodu ano/ne/nevyplněno — určí druh ceny po slevě u řádků, které se
   * teprve potvrdí. Na server jde jen ano/ne k účtence, ne seznam karet uživatele.
   */
  setLoyaltyCard(id: string, used: boolean | null) {
    const document = graphql(`
      mutation SetReceiptLoyaltyCard($id: ID!, $used: Boolean, $country: String) {
        setReceiptLoyaltyCard(id: $id, used: $used) {
          ...ReceiptDetailFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, used, country: this.country() })
      .pipe(map((data) => data.setReceiptLoyaltyCard));
  }

  /** Jen připraví řádek k potvrzení (stav SUGGESTED) — cenu zapíše až `confirmLines`. */
  matchLine(lineId: string, productId: string, newProduct = false) {
    const document = graphql(`
      mutation MatchReceiptLine($lineId: ID!, $productId: ID!, $newProduct: Boolean) {
        matchReceiptLine(lineId: $lineId, productId: $productId, newProduct: $newProduct) {
          ...ReceiptLineFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { lineId, productId, newProduct })
      .pipe(map((data) => data.matchReceiptLine));
  }

  ignoreLine(lineId: string) {
    const document = graphql(`
      mutation IgnoreReceiptLine($lineId: ID!) {
        ignoreReceiptLine(lineId: $lineId) {
          ...ReceiptLineFields
        }
      }
    `);
    return this.graphQl.execute(document, { lineId }).pipe(map((data) => data.ignoreReceiptLine));
  }

  unmatchLine(lineId: string) {
    const document = graphql(`
      mutation UnmatchReceiptLine($lineId: ID!) {
        unmatchReceiptLine(lineId: $lineId) {
          ...ReceiptLineFields
        }
      }
    `);
    return this.graphQl.execute(document, { lineId }).pipe(map((data) => data.unmatchReceiptLine));
  }

  /**
   * Zapíše ceny z vybraných řádků — každý řádek zvlášť, kolize jednoho (stejná cena týž den)
   * ostatní neshodí a vrátí se ve `skipped` se `skipReason`. S `publishUnmatched` (web ho posílá
   * vždy) se zveřejní i nespárované řádky: cena se zapíše na „zboží z účtenky"
   * (`matchSource: RECEIPT_ITEM`), záloha a vratný obal se přeskočí s `RECEIPT_LINE_NOT_PRODUCT`.
   */
  confirmLines(receiptId: string, lineIds: string[], publishUnmatched = true) {
    const document = graphql(`
      mutation ConfirmReceiptLines(
        $receiptId: ID!
        $lineIds: [ID!]!
        $publishUnmatched: Boolean
        $country: String
      ) {
        confirmReceiptLines(
          receiptId: $receiptId
          lineIds: $lineIds
          publishUnmatched: $publishUnmatched
        ) {
          receipt {
            ...ReceiptDetailFields
          }
          confirmed
          skipped {
            ...ReceiptLineFields
          }
        }
      }
    `);
    return this.graphQl
      .execute(document, { receiptId, lineIds, publishUnmatched, country: this.country() })
      .pipe(map((data) => data.confirmReceiptLines));
  }

  markSeen(id: string) {
    const document = graphql(`
      mutation MarkReceiptSeen($id: ID!) {
        markReceiptSeen(id: $id) {
          id
          unseen
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(
      map((data) => data.markReceiptSeen),
      tap(() => this.refreshSummary()),
    );
  }

  /** Smaže účtenku i s obrázky; už potvrzené ceny zůstávají (docs/soukromi.md). */
  delete(id: string) {
    const document = graphql(`
      mutation DeleteReceipt($id: ID!) {
        deleteReceipt(id: $id)
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(
      map((data) => data.deleteReceipt),
      tap(() => this.refreshSummary()),
    );
  }

  /**
   * `POST /api/receipts` — části v pořadí shora dolů pod stejným jménem `images`. Události
   * nahrávání (`reportProgress`) jdou ven, ať UI může ukázat průběh u delší účtenky.
   */
  upload(request: ReceiptUploadRequest): Observable<HttpEvent<ReceiptUploadResponse>> {
    const formData = new FormData();
    request.parts.forEach((part, index) => formData.append('images', part, `part-${index}.jpg`));
    formData.append('consentVersion', String(request.consentVersion));
    formData.append('archiveConsent', String(request.archiveConsent));
    if (request.capturedAt) formData.append('capturedAt', request.capturedAt);
    return this.http.post<ReceiptUploadResponse>('/api/receipts', formData, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /**
   * Obrázek účtenky jako Blob — endpoint obslouží jen vlastníka (Bearer přidá `tokenInterceptor`),
   * takže `<img src>` na cestu napřímo nejde. Volající si z Blobu udělá object URL a po sobě ho
   * uvolní (`URL.revokeObjectURL`).
   */
  image(path: string): Observable<Blob> {
    return this.http.get(path, { responseType: 'blob' });
  }
}
