/**
 * Typy odvozené z generovaného GraphQL kontraktu (`npm run codegen`, viz `../../../codegen.ts`
 * a CLAUDE.md) — jediný zdroj pravdy je `backend/src/main/resources/graphql/schema.graphqls`.
 * Tenhle soubor sám žádný typ nedefinuje, jen z generovaných typů/fragmentů skládá pohodlnější
 * jména pro zbytek appky, ať 18 souborů, co odtud importuje, nemusí sahat přímo do
 * `models/generated/`. Doménové komentáře (proč je `lat` nullable, co znamená `verified`
 * apod.) jsou teď přímo ve `schema.graphqls` jako docstringy a codegen je propsal do
 * generovaných typů.
 */
import type {
  CompanyByIcoQuery,
  CreateProductFromOffInput,
  CreateProductInput,
  CreateStoreInput,
  FlagProductMutation,
  DuplicateCandidatesQuery,
  FlaggedRecordsQuery,
  FxInfoQuery,
  GeocodeAddressQuery,
  LeafletDetailFieldsFragment,
  LeafletItemFieldsFragment,
  LeafletItemInput,
  LeafletSourceFieldsFragment,
  LeafletSourceInput,
  LeafletSummaryFieldsFragment,
  OsmStoresAtAddressQuery,
  ModerationNoticeFieldsFragment,
  ModerationObservationsQuery,
  MyEditsQuery,
  MyNoticeMatchesQuery,
  MyObservationsQuery,
  MyProductsQuery,
  MyReceiptsQuery,
  MyReviewsQuery,
  MyStoresQuery,
  PhotoFieldsFragment,
  PriceAnnouncementFieldsFragment,
  PriceCurrentFieldsFragment,
  PriceHistoryQuery,
  ProductDetailFieldsFragment,
  ProductLookupByCodeQuery,
  ProductNoticeFieldsFragment,
  ProductNoticesQuery,
  ProductReviewFieldsFragment,
  ProductReviewsQuery,
  ProductSummaryFieldsFragment,
  ConfirmReceiptLinesMutation,
  PublicationStatusFieldsFragment,
  ReceiptDetailFieldsFragment,
  ReceiptLineFieldsFragment,
  ReceiptListFieldsFragment,
  RematchReceiptItemMutation,
  ReverseGeocodeQuery,
  SearchFacetsQuery,
  SearchItemFieldsFragment,
  SearchProductsQuery,
  SearchStoresQuery,
  StoreDetailFieldsFragment,
  StoreFieldsFragment,
  SubmitObservationsInput,
  SubmitObservationsMutation,
  UpdateProductInput,
  UpdateStoreInput,
} from './generated/graphql';

export {
  ClientKind,
  Confidence,
  ExternalLinkKind,
  GeoSource,
  NetContentUom,
  PriceKind,
  ProductCreatedVia,
  ProductSort,
  ProductStatus,
  PublicationState,
  QuantityBasis,
  QuantityUnit,
  ReceiptLineStatus,
  ReceiptMatchSource,
  ReceiptProcessingStatus,
  ReceiptReviewStatus,
  ReceiptSumStatus,
  RecordType,
  UnitBase,
} from './generated/enums';

export type {
  CreateProductFromOffInput,
  CreateProductInput,
  CreateStoreInput,
  LeafletItemInput,
  LeafletSourceInput,
  SubmitObservationsInput,
  UpdateProductInput,
  UpdateStoreInput,
};

export type Brand = NonNullable<ProductSummaryFieldsFragment['brand']>;
export type Category = ProductSummaryFieldsFragment['category'];
export type RetailChain = NonNullable<StoreFieldsFragment['chain']>;

/** Fotka zboží nebo provozovny (core.media) — nahrává se přes REST, ne přes tuhle mutaci. */
export type Photo = PhotoFieldsFragment;

/**
 * Obchod bez fotek (StoreFields) — pro řádky cen, výsledky hledání apod. `photos` je tu jen
 * optional, ať se dá stejný typ použít i pro `StoreDetailFields` (detail obchodu, kde fotky
 * skutečně přijdou); kde je fragment lehčí, pole prostě chybí.
 */
export type Store = StoreFieldsFragment & Partial<Pick<StoreDetailFieldsFragment, 'photos'>>;

export type PriceCurrent = PriceCurrentFieldsFragment;

/** Plný detail produktu (karta produktu) — vždy z fragmentu ProductDetailFields. */
export type Product = ProductDetailFieldsFragment;

/** "Tvoje cena" — poslední vlastní zápis přihlášeného uživatele, i dřív než ho zpracuje agregace. */
export type MyPrice = ProductDetailFieldsFragment['myPrices'][number];

/** Lehčí varianta Product pro řádek seznamu hledání — bez cen a agregátů (ty jsou na ProductSearchItem). */
export type ProductSummary = ProductSummaryFieldsFragment;

export type ProductStats = ProductDetailFieldsFragment['stats'];

/** Průměr hvězdiček 1,00–5,00 (5 nejlepší). average je null, dokud nikdo nehodnotil. */
export type ProductQuality = ProductDetailFieldsFragment['quality'];

export type ExternalLink = ProductDetailFieldsFragment['externalLinks'][number];

/** Jedna recenze pod zbožím — autor je tu vždy vidět (docs/soukromi.md, "Podepsaná recenze"). */
export type ProductReview = ProductReviewFieldsFragment;
export type ProductReviewResult = ProductReviewsQuery['productReviews'];

/**
 * Kandidát ze skenu/zadání EANu, který v katalogu ještě není, ale zná ho Open Food Facts
 * (`productLookupByCode`, status `OFF_CANDIDATE`) — client-preset generuje jen inline tvary
 * dotazů, ne pojmenované typy schématu, proto je alias tady, stejně jako `GeocodeCandidate` níž.
 */
export type ExternalProductCandidate = NonNullable<
  ProductLookupByCodeQuery['productLookupByCode']['candidate']
>;

export type ProductLookupResult = ProductLookupByCodeQuery['productLookupByCode'];

/** Řádek seznamu hledání — agregáty spočítané spolu s hledáním, respektují filtr obchod/město. */
export type ProductSearchItem = SearchItemFieldsFragment;

export type ProductSearchResult = SearchProductsQuery['searchProducts'];
export type SearchFacets = SearchFacetsQuery['searchFacets'];
export type PricePoint = PriceHistoryQuery['priceHistory']['points'][number];
export type PriceHistory = PriceHistoryQuery['priceHistory'];
export type PriceObservation = SubmitObservationsMutation['submitObservations'][number];
export type StoreSearchResult = SearchStoresQuery['searchStores'];

/** Kandidát ze serveru OpenStreetMap Nominatim — nic z tohohle se neukládá kromě lat/lon/osmRef zvoleného kandidáta. */
export type GeocodeCandidate = GeocodeAddressQuery['geocodeAddress']['candidates'][number];
export type GeocodeResult = GeocodeAddressQuery['geocodeAddress'];

/**
 * Provozovna z OpenStreetMap kolem adresy z účtenky (`osmStoresAtAddress`) — nabídka k založení
 * obchodu. Nic se samo neukládá; potvrzený kandidát vznikne jako `dataOrigin = OSM_DERIVED`.
 */
export type OsmStoreCandidate = OsmStoresAtAddressQuery['osmStoresAtAddress']['candidates'][number];
export type OsmStoreCandidateResult = OsmStoresAtAddressQuery['osmStoresAtAddress'];

/** Opačný směr — souřadnice na adresu, pro tlačítko "Použít mou polohu" při editaci obchodu. */
export type ReverseGeocodeResult = ReverseGeocodeQuery['reverseGeocode'];

/** Údaje o firmě z veřejného rejstříku ARES podle IČO — předvyplnění formuláře obchodu. */
export type CompanyInfo = NonNullable<CompanyByIcoQuery['companyByIco']>;

export type FlagResult = FlagProductMutation['flagRecord'];

/** Zobrazovací měny a stav kurzovního lístku ČNB — pro atribuci na kartě Zdroje dat (docs/lokalizace.md). */
export type FxInfo = FxInfoQuery['fxInfo'];

/**
 * "Moje příspěvky" (docs/datovy-model.md, "Uživatelská vrstva nad globálními daty") — kdy se
 * vlastní záznam propaguje globálně, jeden typ pro všechny čtyři sekce výpisu.
 */
export type PublicationStatus = PublicationStatusFieldsFragment;
export type MyProductItem = MyProductsQuery['myProducts']['items'][number];
export type MyStoreItem = MyStoresQuery['myStores']['items'][number];
export type MyObservationItem = MyObservationsQuery['myObservations']['items'][number];
export type MyEditItem = MyEditsQuery['myEdits']['items'][number];

/** Vlastní recenze s textem — na rozdíl od ProductReview i skryté moderací (autor vidí proč). */
export type MyReviewItem = MyReviewsQuery['myReviews']['items'][number];

/** Fronta k přezkumu (docs/reputace.md, "Moderace") — jen moderátor (T4). */
export type FlaggedRecordItem = FlaggedRecordsQuery['flaggedRecords']['items'][number];

/** Dvojice podezřele podobných bezkódových položek — fronta duplicit v moderaci. */
export type DuplicateCandidateItem =
  DuplicateCandidatesQuery['duplicateCandidates']['items'][number];

/** Cena k moderátorskému přezkumu — nesouhlas s cenou nejde nahlásit komunitně, viz setObservationRejected. */
export type ModerationObservationItem =
  ModerationObservationsQuery['moderationObservations']['items'][number];

/**
 * Upozornění ke zboží v moderátorském pohledu (docs/upozorneni.md) — všechny stavy, i vazby
 * navržené agentem (`SUGGESTED`) a neveřejná poznámka k ověření. Jen moderátor.
 */
export type ModerationNotice = ModerationNoticeFieldsFragment;
export type ModerationNoticeLink = ModerationNotice['links'][number];

/**
 * Veřejné upozornění ke zboží (docs/upozorneni.md) — jen zveřejněné, v době platnosti,
 * s potvrzenými vazbami. Ikonka u miniatury nese jen `NoticeBadge` (sentiment a závažnost).
 */
export type ProductNotice = ProductNoticeFieldsFragment;
export type ProductNoticeLink = ProductNotice['links'][number];
export type NoticeBadge = NonNullable<ProductSummaryFieldsFragment['noticeBadge']>;
export type ProductNoticeResult = ProductNoticesQuery['productNotices'];

/**
 * Upozornění ke zboží přihlášeného uživatele (`myNoticeMatches`) — pár upozornění a zboží
 * z jeho cen nebo účtenek; `product` je `null`, když zboží mezitím přestalo být vidět.
 */
export type OwnNoticeMatch = MyNoticeMatchesQuery['myNoticeMatches'][number];
export type ModerationNoticeTranslation = ModerationNotice['translations'][number];

/**
 * Účtenky (docs/datovy-model.md, „Účtenky") — soukromé, vidí je jen vlastník. Řádek seznamu
 * je lehčí (bez řádků a obrázků), detail nese řádky k párování i cesty k obrázkům.
 */
export type ReceiptListItem = ReceiptListFieldsFragment;
export type ReceiptDetail = ReceiptDetailFieldsFragment;
export type ReceiptLine = ReceiptLineFieldsFragment;
export type ReceiptLineCounts = ReceiptListFieldsFragment['lineCounts'];
/** Počty vlastních účtenek ve skupinách filtru seznamu (`ReceiptListFilter`) — nepřekrývají se. */
export type ReceiptFilterCounts = MyReceiptsQuery['myReceipts']['filterCounts'];
export type ConfirmReceiptLinesResult = ConfirmReceiptLinesMutation['confirmReceiptLines'];

/**
 * Výsledek dopárování „zboží z účtenky" — `merged` = sloučeno celé, jinak se přesunuly jen
 * vlastní ceny a sloučení pro všechny čeká na další hlasy (`votes` z `votesRequired`).
 */
export type RematchReceiptItemResult = RematchReceiptItemMutation['rematchReceiptItem'];

/** Označení zboží na účtenkách jednoho řetězce/obchodu (Product.storeLabels). */
export type ProductStoreLabel = ProductDetailFieldsFragment['storeLabels'][number];

/**
 * Akční letáky (docs/letaky.md) — moderátorský pohled: řádek seznamu, detail se stránkami
 * a položkami, kandidát zboží od serveru. Jen moderátor; zdroje letáků jen admin.
 */
export type LeafletSummary = LeafletSummaryFieldsFragment;
export type LeafletDetail = LeafletDetailFieldsFragment;
export type LeafletItem = LeafletItemFieldsFragment;
export type LeafletPageImage = LeafletDetail['pages'][number];
export type LeafletBbox = NonNullable<LeafletItem['bbox']>;
export type LeafletCandidate = LeafletItem['candidates'][number];
/** Zboží u položky letáku — souhrn zboží s jednotkou gramáže navíc. */
export type LeafletProduct = LeafletCandidate['product'];
export type LeafletSource = LeafletSourceFieldsFragment;

/**
 * Akce z letáku u zboží (`Product.announcements`) — oznámení řetězce s platností od–do, ne
 * cena z regálu; do tabulky cen ani grafu nevstupuje (docs/letaky.md, „Zásady").
 */
export type PriceAnnouncement = PriceAnnouncementFieldsFragment;
