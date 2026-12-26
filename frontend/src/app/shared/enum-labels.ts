import {
  ClientKind,
  Confidence,
  ExternalLinkKind,
  GeoSource,
  NetContentUom,
  PriceKind,
  ProductSort,
  QuantityBasis,
  RecordType,
} from '../models/catalog';
import {
  ChainCategory,
  ChainFormat,
  ChainStatus,
  ErrorCode,
  FeedbackThreadStatus,
  FeedbackThreadType,
  LeafletFetchKind,
  LeafletItemStatus,
  LeafletStatus,
  NoticeKind,
  NoticeMatchMethod,
  NoticeOrigin,
  NoticeSentiment,
  NoticeSeverity,
  NoticeStatus,
  QuantityUnit,
  ReceiptLineStatus,
  ReceiptListFilter,
  ReceiptMatchSource,
  ReceiptProcessingStatus,
  ReceiptReviewStatus,
  StoreCountQualifier,
} from '../models/generated/enums';

/**
 * Překladové KLÍČE (ne texty) na jedno místo — `Record<PriceKind, string>` nad generovaným
 * enumem (models/generated/enums.ts) pořád shodí kompilaci, jakmile schéma přidá hodnotu bez
 * klíče. Že klíč skutečně existuje ve všech čtyřech jazycích, hlídá `i18n.spec.ts`, ne
 * kompilátor — obě kontroly dohromady jsou "druhá polovina triku" (docs/lokalizace.md).
 * V šablonách se používá s `TranslocoPipe`, např. `{{ PRICE_KIND_KEYS[mp.priceKind] | transloco }}`.
 */
export const PRICE_KIND_KEYS: Record<PriceKind, string> = {
  [PriceKind.Regular]: 'enum.priceKind.REGULAR',
  [PriceKind.Promo]: 'enum.priceKind.PROMO',
  [PriceKind.ClubCard]: 'enum.priceKind.CLUB_CARD',
  [PriceKind.Clearance]: 'enum.priceKind.CLEARANCE',
  [PriceKind.Multibuy]: 'enum.priceKind.MULTIBUY',
};

export const QUANTITY_BASIS_KEYS: Record<QuantityBasis, string> = {
  [QuantityBasis.Package]: 'enum.quantityBasis.PACKAGE',
  [QuantityBasis.PerKg]: 'enum.quantityBasis.PER_KG',
  [QuantityBasis.PerL]: 'enum.quantityBasis.PER_L',
  [QuantityBasis.PerPiece]: 'enum.quantityBasis.PER_PIECE',
};

export const PRODUCT_SORT_KEYS: Record<ProductSort, string> = {
  [ProductSort.ReportCount]: 'enum.productSort.REPORT_COUNT',
  [ProductSort.PriceAsc]: 'enum.productSort.PRICE_ASC',
  [ProductSort.Quality]: 'enum.productSort.QUALITY',
  [ProductSort.LastReported]: 'enum.productSort.LAST_REPORTED',
  [ProductSort.Name]: 'enum.productSort.NAME',
};

export const CONFIDENCE_KEYS: Record<Confidence, string> = {
  [Confidence.High]: 'enum.confidence.HIGH',
  [Confidence.Medium]: 'enum.confidence.MEDIUM',
  [Confidence.Low]: 'enum.confidence.LOW',
};

export const NET_CONTENT_UOM_KEYS: Record<NetContentUom, string> = {
  [NetContentUom.G]: 'enum.netContentUom.G',
  [NetContentUom.Kg]: 'enum.netContentUom.KG',
  [NetContentUom.Ml]: 'enum.netContentUom.ML',
  [NetContentUom.L]: 'enum.netContentUom.L',
  [NetContentUom.Pcs]: 'enum.netContentUom.PCS',
};

export const EXTERNAL_LINK_KIND_KEYS: Record<ExternalLinkKind, string> = {
  [ExternalLinkKind.OpenFoodFacts]: 'enum.externalLinkKind.OPEN_FOOD_FACTS',
  [ExternalLinkKind.ENumbers]: 'enum.externalLinkKind.E_NUMBERS',
};

export const GEO_SOURCE_KEYS: Record<GeoSource, string> = {
  [GeoSource.Community]: 'enum.geoSource.COMMUNITY',
  [GeoSource.Osm]: 'enum.geoSource.OSM',
};

export const RECORD_TYPE_KEYS: Record<RecordType, string> = {
  [RecordType.Product]: 'enum.recordType.PRODUCT',
  [RecordType.Store]: 'enum.recordType.STORE',
  [RecordType.Photo]: 'enum.recordType.PHOTO',
  [RecordType.Review]: 'enum.recordType.REVIEW',
};

/** Typ vlákna zpětné vazby — jen k roztřídění (nabídka ve formuláři, štítek v seznamech). */
export const FEEDBACK_THREAD_TYPE_KEYS: Record<FeedbackThreadType, string> = {
  [FeedbackThreadType.Bug]: 'enum.feedbackThreadType.BUG',
  [FeedbackThreadType.Idea]: 'enum.feedbackThreadType.IDEA',
  [FeedbackThreadType.Question]: 'enum.feedbackThreadType.QUESTION',
  [FeedbackThreadType.Praise]: 'enum.feedbackThreadType.PRAISE',
};

/**
 * Stav vlákna — vidí ho uživatel i správce. NEW = správce ještě nečetl, CLOSED = do vlákna už
 * psát nejde (a běží odpočet retence, docs/soukromi.md).
 */
export const FEEDBACK_THREAD_STATUS_KEYS: Record<FeedbackThreadStatus, string> = {
  [FeedbackThreadStatus.New]: 'enum.feedbackThreadStatus.NEW',
  [FeedbackThreadStatus.Read]: 'enum.feedbackThreadStatus.READ',
  [FeedbackThreadStatus.Answered]: 'enum.feedbackThreadStatus.ANSWERED',
  [FeedbackThreadStatus.Resolved]: 'enum.feedbackThreadStatus.RESOLVED',
  [FeedbackThreadStatus.Closed]: 'enum.feedbackThreadStatus.CLOSED',
};

/**
 * Odkud přišel záznam (server z X-Client-Kind) — popisek u hodnocení 👍/👎 a platforma
 * v technických údajích vlákna.
 */
export const CLIENT_KIND_KEYS: Record<ClientKind, string> = {
  [ClientKind.Web]: 'enum.clientKind.WEB',
  [ClientKind.Android]: 'enum.clientKind.ANDROID',
};

/**
 * Účtenky (docs/datovy-model.md, „Účtenky") — stav strojového zpracování a stav párování jsou
 * dvě nezávislé osy. Štítek v seznamu ukazuje zpracování, dokud stroj nedoběhl, a pak párování
 * (`receiptStatusKey` ve `features/receipts/receipt-status.ts`).
 */
export const RECEIPT_PROCESSING_STATUS_KEYS: Record<ReceiptProcessingStatus, string> = {
  [ReceiptProcessingStatus.Queued]: 'enum.receiptProcessingStatus.QUEUED',
  [ReceiptProcessingStatus.Processing]: 'enum.receiptProcessingStatus.PROCESSING',
  [ReceiptProcessingStatus.Processed]: 'enum.receiptProcessingStatus.PROCESSED',
  [ReceiptProcessingStatus.NotAReceipt]: 'enum.receiptProcessingStatus.NOT_A_RECEIPT',
  [ReceiptProcessingStatus.Unreadable]: 'enum.receiptProcessingStatus.UNREADABLE',
  [ReceiptProcessingStatus.Failed]: 'enum.receiptProcessingStatus.FAILED',
};

export const RECEIPT_REVIEW_STATUS_KEYS: Record<ReceiptReviewStatus, string> = {
  [ReceiptReviewStatus.Pending]: 'enum.receiptReviewStatus.PENDING',
  [ReceiptReviewStatus.InProgress]: 'enum.receiptReviewStatus.IN_PROGRESS',
  [ReceiptReviewStatus.Done]: 'enum.receiptReviewStatus.DONE',
};

/**
 * Skupiny filtru v seznamu účtenek — souhrn obou os stavu z pohledu „co s tím mám udělat",
 * proto vlastní popisky, ne popisky `processingStatus`/`reviewStatus`. Pořadí v liště:
 * `RECEIPT_LIST_FILTERS` ve `features/receipts/receipt-status.ts`.
 */
export const RECEIPT_LIST_FILTER_KEYS: Record<ReceiptListFilter, string> = {
  [ReceiptListFilter.All]: 'enum.receiptListFilter.ALL',
  [ReceiptListFilter.ToReview]: 'enum.receiptListFilter.TO_REVIEW',
  [ReceiptListFilter.Processing]: 'enum.receiptListFilter.PROCESSING',
  [ReceiptListFilter.Done]: 'enum.receiptListFilter.DONE',
  [ReceiptListFilter.Failed]: 'enum.receiptListFilter.FAILED',
};

export const RECEIPT_LINE_STATUS_KEYS: Record<ReceiptLineStatus, string> = {
  [ReceiptLineStatus.Unmatched]: 'enum.receiptLineStatus.UNMATCHED',
  [ReceiptLineStatus.Suggested]: 'enum.receiptLineStatus.SUGGESTED',
  [ReceiptLineStatus.Matched]: 'enum.receiptLineStatus.MATCHED',
  [ReceiptLineStatus.Ignored]: 'enum.receiptLineStatus.IGNORED',
};

/** Proč server (nebo uživatel) řádek k zboží přiřadil — drobný popisek u návrhu. */
export const RECEIPT_MATCH_SOURCE_KEYS: Record<ReceiptMatchSource, string> = {
  [ReceiptMatchSource.Code]: 'enum.receiptMatchSource.CODE',
  [ReceiptMatchSource.Label]: 'enum.receiptMatchSource.LABEL',
  [ReceiptMatchSource.Fuzzy]: 'enum.receiptMatchSource.FUZZY',
  [ReceiptMatchSource.Off]: 'enum.receiptMatchSource.OFF',
  [ReceiptMatchSource.User]: 'enum.receiptMatchSource.USER',
  [ReceiptMatchSource.NewProduct]: 'enum.receiptMatchSource.NEW_PRODUCT',
  [ReceiptMatchSource.ReceiptItem]: 'enum.receiptMatchSource.RECEIPT_ITEM',
};

/** Jednotka množství na řádku účtenky — u KG/L je `unitPrice` cena za kg/l, ne zaplacená částka. */
export const QUANTITY_UNIT_KEYS: Record<QuantityUnit, string> = {
  [QuantityUnit.Pcs]: 'enum.quantityUnit.PCS',
  [QuantityUnit.Kg]: 'enum.quantityUnit.KG',
  [QuantityUnit.L]: 'enum.quantityUnit.L',
};

/**
 * Upozornění ke zboží (docs/upozorneni.md, „Druhy a sentiment") — popisky jsou v kořenovém
 * bundlu, ne ve scope moderace, protože je bude potřebovat i veřejné zobrazení (fáze 3).
 */
export const NOTICE_KIND_KEYS: Record<NoticeKind, string> = {
  [NoticeKind.Recall]: 'enum.noticeKind.RECALL',
  [NoticeKind.AuthorityFinding]: 'enum.noticeKind.AUTHORITY_FINDING',
  [NoticeKind.TestNegative]: 'enum.noticeKind.TEST_NEGATIVE',
  [NoticeKind.TestPositive]: 'enum.noticeKind.TEST_POSITIVE',
  [NoticeKind.Award]: 'enum.noticeKind.AWARD',
};

export const NOTICE_SENTIMENT_KEYS: Record<NoticeSentiment, string> = {
  [NoticeSentiment.Negative]: 'enum.noticeSentiment.NEGATIVE',
  [NoticeSentiment.Positive]: 'enum.noticeSentiment.POSITIVE',
};

/** `HIGH` = nejíst/nepoužívat, vrátit — smí ho mít jen `RECALL`. */
export const NOTICE_SEVERITY_KEYS: Record<NoticeSeverity, string> = {
  [NoticeSeverity.High]: 'enum.noticeSeverity.HIGH',
  [NoticeSeverity.Info]: 'enum.noticeSeverity.INFO',
};

export const NOTICE_STATUS_KEYS: Record<NoticeStatus, string> = {
  [NoticeStatus.Draft]: 'enum.noticeStatus.DRAFT',
  [NoticeStatus.Published]: 'enum.noticeStatus.PUBLISHED',
  [NoticeStatus.Rejected]: 'enum.noticeStatus.REJECTED',
  [NoticeStatus.Withdrawn]: 'enum.noticeStatus.WITHDRAWN',
};

/**
 * Kdo upozornění založil. Agent jinak jen navrhuje — sám zveřejní jen nález z úředního zdroje
 * (`ModerationNotice.autoPublished`).
 */
export const NOTICE_ORIGIN_KEYS: Record<NoticeOrigin, string> = {
  [NoticeOrigin.Agent]: 'enum.noticeOrigin.AGENT',
  [NoticeOrigin.Moderator]: 'enum.noticeOrigin.MODERATOR',
};

/** Jak vznikla vazba upozornění na zboží — sám potvrdit smí agent jen přesnou shodu EANu. */
export const NOTICE_MATCH_METHOD_KEYS: Record<NoticeMatchMethod, string> = {
  [NoticeMatchMethod.EanExact]: 'enum.noticeMatchMethod.EAN_EXACT',
  [NoticeMatchMethod.BrandModel]: 'enum.noticeMatchMethod.BRAND_MODEL',
  [NoticeMatchMethod.Fuzzy]: 'enum.noticeMatchMethod.FUZZY',
  [NoticeMatchMethod.Manual]: 'enum.noticeMatchMethod.MANUAL',
};

/**
 * Úvodní věta nad shrnutím upozornění (karta u zboží, seznam `/notices`). Negativní druhy mají
 * společnou větu — druh sám je napsaný hned nad ní, věta ho jen uvádí a odkazuje na zdroj.
 */
export const NOTICE_LEAD_KEYS: Record<NoticeKind, string> = {
  [NoticeKind.Recall]: 'notice.lead.warning',
  [NoticeKind.AuthorityFinding]: 'notice.lead.warning',
  [NoticeKind.TestNegative]: 'notice.lead.warning',
  [NoticeKind.TestPositive]: 'notice.lead.test',
  [NoticeKind.Award]: 'notice.lead.award',
};

/**
 * Akční letáky (docs/letaky.md, „Stavy letáku") — stav zpracování letáku a rozhodnutí
 * moderátora o položce. Popisky jsou v kořenovém bundlu, ať je má moderace i správa zdrojů.
 */
export const LEAFLET_STATUS_KEYS: Record<LeafletStatus, string> = {
  [LeafletStatus.Queued]: 'enum.leafletStatus.QUEUED',
  [LeafletStatus.Processing]: 'enum.leafletStatus.PROCESSING',
  [LeafletStatus.Recognized]: 'enum.leafletStatus.RECOGNIZED',
  [LeafletStatus.Approved]: 'enum.leafletStatus.APPROVED',
  [LeafletStatus.Rejected]: 'enum.leafletStatus.REJECTED',
  [LeafletStatus.Failed]: 'enum.leafletStatus.FAILED',
};

export const LEAFLET_ITEM_STATUS_KEYS: Record<LeafletItemStatus, string> = {
  [LeafletItemStatus.Pending]: 'enum.leafletItemStatus.PENDING',
  [LeafletItemStatus.Approved]: 'enum.leafletItemStatus.APPROVED',
  [LeafletItemStatus.Skipped]: 'enum.leafletItemStatus.SKIPPED',
};

/** Jak agent zdroj letáků stahuje — stálá URL letáku, nebo stránka s odkazy. */
export const LEAFLET_FETCH_KIND_KEYS: Record<LeafletFetchKind, string> = {
  [LeafletFetchKind.DirectPdf]: 'enum.leafletFetchKind.DIRECT_PDF',
  [LeafletFetchKind.IndexPage]: 'enum.leafletFetchKind.INDEX_PAGE',
};

/** Sortiment řetězce (správa řetězců). */
export const CHAIN_CATEGORY_KEYS: Record<ChainCategory, string> = {
  [ChainCategory.Grocery]: 'enum.chainCategory.GROCERY',
  [ChainCategory.Drugstore]: 'enum.chainCategory.DRUGSTORE',
  [ChainCategory.Electronics]: 'enum.chainCategory.ELECTRONICS',
  [ChainCategory.Diy]: 'enum.chainCategory.DIY',
  [ChainCategory.Furniture]: 'enum.chainCategory.FURNITURE',
  [ChainCategory.GeneralDiscount]: 'enum.chainCategory.GENERAL_DISCOUNT',
  [ChainCategory.Sport]: 'enum.chainCategory.SPORT',
  [ChainCategory.Fashion]: 'enum.chainCategory.FASHION',
};

/** Formát prodejen (správa řetězců). */
export const CHAIN_FORMAT_KEYS: Record<ChainFormat, string> = {
  [ChainFormat.Supermarket]: 'enum.chainFormat.SUPERMARKET',
  [ChainFormat.Hypermarket]: 'enum.chainFormat.HYPERMARKET',
  [ChainFormat.Discount]: 'enum.chainFormat.DISCOUNT',
  [ChainFormat.Convenience]: 'enum.chainFormat.CONVENIENCE',
  [ChainFormat.Cooperative]: 'enum.chainFormat.COOPERATIVE',
  [ChainFormat.Franchise]: 'enum.chainFormat.FRANCHISE',
  [ChainFormat.Wholesale]: 'enum.chainFormat.WHOLESALE',
  [ChainFormat.Online]: 'enum.chainFormat.ONLINE',
  [ChainFormat.Organic]: 'enum.chainFormat.ORGANIC',
};

/** Stav řetězce na trhu (správa řetězců). */
export const CHAIN_STATUS_KEYS: Record<ChainStatus, string> = {
  [ChainStatus.Active]: 'enum.chainStatus.ACTIVE',
  [ChainStatus.OwnershipChange]: 'enum.chainStatus.OWNERSHIP_CHANGE',
  [ChainStatus.Closing]: 'enum.chainStatus.CLOSING',
  [ChainStatus.Planned]: 'enum.chainStatus.PLANNED',
  [ChainStatus.Defunct]: 'enum.chainStatus.DEFUNCT',
};

/** Přesnost počtu prodejen (správa řetězců). */
export const STORE_COUNT_QUALIFIER_KEYS: Record<StoreCountQualifier, string> = {
  [StoreCountQualifier.Exact]: 'enum.storeCountQualifier.EXACT',
  [StoreCountQualifier.Min]: 'enum.storeCountQualifier.MIN',
  [StoreCountQualifier.Approx]: 'enum.storeCountQualifier.APPROX',
};

/** Díky `enum ErrorCode` ve `schema.graphqls` (docs/lokalizace.md) generuje codegen i tohle zadarmo. */
export const ERROR_CODE_KEYS: Record<ErrorCode, string> = {
  [ErrorCode.OffUnavailable]: 'errors.OFF_UNAVAILABLE',
  [ErrorCode.OffProductNotFound]: 'errors.OFF_PRODUCT_NOT_FOUND',
  [ErrorCode.ProductNotFound]: 'errors.PRODUCT_NOT_FOUND',
  [ErrorCode.StoreNotFound]: 'errors.STORE_NOT_FOUND',
  [ErrorCode.CategoryNotFound]: 'errors.CATEGORY_NOT_FOUND',
  [ErrorCode.ChainNotFound]: 'errors.CHAIN_NOT_FOUND',
  [ErrorCode.ChainRequiresAdmin]: 'errors.CHAIN_REQUIRES_ADMIN',
  [ErrorCode.ChainDuplicate]: 'errors.CHAIN_DUPLICATE',
  [ErrorCode.ChainInvalid]: 'errors.CHAIN_INVALID',
  [ErrorCode.ChainChanged]: 'errors.CHAIN_CHANGED',
  [ErrorCode.ChainCountryMismatch]: 'errors.CHAIN_COUNTRY_MISMATCH',
  [ErrorCode.ProductNameRequired]: 'errors.PRODUCT_NAME_REQUIRED',
  [ErrorCode.ProductNameEmpty]: 'errors.PRODUCT_NAME_EMPTY',
  [ErrorCode.ProductNameLangUnsupported]: 'errors.PRODUCT_NAME_LANG_UNSUPPORTED',
  [ErrorCode.ProductNameLangDuplicate]: 'errors.PRODUCT_NAME_LANG_DUPLICATE',
  [ErrorCode.ProductNameEditSingleLang]: 'errors.PRODUCT_NAME_EDIT_SINGLE_LANG',
  [ErrorCode.ProductCategoryRequired]: 'errors.PRODUCT_CATEGORY_REQUIRED',
  [ErrorCode.ProductUnitBaseRequired]: 'errors.PRODUCT_UNIT_BASE_REQUIRED',
  [ErrorCode.ProductStoreRequired]: 'errors.PRODUCT_STORE_REQUIRED',
  [ErrorCode.ProductTooManyUnconfirmed]: 'errors.PRODUCT_TOO_MANY_UNCONFIRMED',
  [ErrorCode.ProductNotAvailableAtStore]: 'errors.PRODUCT_NOT_AVAILABLE_AT_STORE',
  [ErrorCode.StoreNameRequired]: 'errors.STORE_NAME_REQUIRED',
  [ErrorCode.StoreNameEmpty]: 'errors.STORE_NAME_EMPTY',
  [ErrorCode.StoreCityRequired]: 'errors.STORE_CITY_REQUIRED',
  [ErrorCode.StoreCityEmpty]: 'errors.STORE_CITY_EMPTY',
  [ErrorCode.StoreUrlInvalid]: 'errors.STORE_URL_INVALID',
  [ErrorCode.StoreOsmOriginRequiresRef]: 'errors.STORE_OSM_ORIGIN_REQUIRES_REF',
  [ErrorCode.StoreDataOriginInvalid]: 'errors.STORE_DATA_ORIGIN_INVALID',
  [ErrorCode.CompanyIdInvalid]: 'errors.COMPANY_ID_INVALID',
  [ErrorCode.UnsupportedCountry]: 'errors.UNSUPPORTED_COUNTRY',
  [ErrorCode.StoreCountryEditRequiresTrust]: 'errors.STORE_COUNTRY_EDIT_REQUIRES_TRUST',
  [ErrorCode.ProductCreateRequiresLogin]: 'errors.PRODUCT_CREATE_REQUIRES_LOGIN',
  [ErrorCode.ProductEditRequiresLogin]: 'errors.PRODUCT_EDIT_REQUIRES_LOGIN',
  [ErrorCode.StoreCreateRequiresLogin]: 'errors.STORE_CREATE_REQUIRES_LOGIN',
  [ErrorCode.StoreEditRequiresLogin]: 'errors.STORE_EDIT_REQUIRES_LOGIN',
  [ErrorCode.DuplicateProductCode]: 'errors.DUPLICATE_PRODUCT_CODE',
  [ErrorCode.DuplicateGenericProduct]: 'errors.DUPLICATE_GENERIC_PRODUCT',
  [ErrorCode.DuplicateStore]: 'errors.DUPLICATE_STORE',
  [ErrorCode.PhotoUploadRequiresLogin]: 'errors.PHOTO_UPLOAD_REQUIRES_LOGIN',
  [ErrorCode.PhotoActionRequiresLogin]: 'errors.PHOTO_ACTION_REQUIRES_LOGIN',
  [ErrorCode.PhotoCannotAttachToPhoto]: 'errors.PHOTO_CANNOT_ATTACH_TO_PHOTO',
  [ErrorCode.PhotoCannotAttachToUser]: 'errors.PHOTO_CANNOT_ATTACH_TO_USER',
  [ErrorCode.PhotoLimitReached]: 'errors.PHOTO_LIMIT_REACHED',
  [ErrorCode.PhotoDeleteNotOwner]: 'errors.PHOTO_DELETE_NOT_OWNER',
  [ErrorCode.PhotoUpdateNotOwner]: 'errors.PHOTO_UPDATE_NOT_OWNER',
  [ErrorCode.PhotoNotFound]: 'errors.PHOTO_NOT_FOUND',
  [ErrorCode.PhotoTargetRecordNotFound]: 'errors.PHOTO_TARGET_RECORD_NOT_FOUND',
  [ErrorCode.PhotoTooLarge]: 'errors.PHOTO_TOO_LARGE',
  [ErrorCode.PhotoUnsupportedFormat]: 'errors.PHOTO_UNSUPPORTED_FORMAT',
  [ErrorCode.PhotoUnreadable]: 'errors.PHOTO_UNREADABLE',
  [ErrorCode.PhotoResolutionTooHigh]: 'errors.PHOTO_RESOLUTION_TOO_HIGH',
  [ErrorCode.ReceiptRequiresLogin]: 'errors.RECEIPT_REQUIRES_LOGIN',
  [ErrorCode.ReceiptNotFound]: 'errors.RECEIPT_NOT_FOUND',
  [ErrorCode.ReceiptLineNotFound]: 'errors.RECEIPT_LINE_NOT_FOUND',
  [ErrorCode.ReceiptConsentRequired]: 'errors.RECEIPT_CONSENT_REQUIRED',
  [ErrorCode.ReceiptImagesRequired]: 'errors.RECEIPT_IMAGES_REQUIRED',
  [ErrorCode.ReceiptTooManyImages]: 'errors.RECEIPT_TOO_MANY_IMAGES',
  [ErrorCode.ReceiptDailyLimit]: 'errors.RECEIPT_DAILY_LIMIT',
  [ErrorCode.ReceiptNotProcessed]: 'errors.RECEIPT_NOT_PROCESSED',
  [ErrorCode.ReceiptStoreRequired]: 'errors.RECEIPT_STORE_REQUIRED',
  [ErrorCode.ReceiptCurrencyMismatch]: 'errors.RECEIPT_CURRENCY_MISMATCH',
  [ErrorCode.ReceiptPurchaseTimeRequired]: 'errors.RECEIPT_PURCHASE_TIME_REQUIRED',
  [ErrorCode.ReceiptPurchaseTimeInFuture]: 'errors.RECEIPT_PURCHASE_TIME_IN_FUTURE',
  [ErrorCode.ReceiptLinePriceMissing]: 'errors.RECEIPT_LINE_PRICE_MISSING',
  [ErrorCode.ReceiptLineNotMatched]: 'errors.RECEIPT_LINE_NOT_MATCHED',
  [ErrorCode.ReceiptResultInvalid]: 'errors.RECEIPT_RESULT_INVALID',
  [ErrorCode.ReceiptLineAlreadyConfirmed]: 'errors.RECEIPT_LINE_ALREADY_CONFIRMED',
  [ErrorCode.ReceiptLineConfirmFailed]: 'errors.RECEIPT_LINE_CONFIRM_FAILED',
  [ErrorCode.ReceiptItemLimit]: 'errors.RECEIPT_ITEM_LIMIT',
  [ErrorCode.ReceiptLineNotProduct]: 'errors.RECEIPT_LINE_NOT_PRODUCT',
  [ErrorCode.ReceiptItemRematchInvalid]: 'errors.RECEIPT_ITEM_REMATCH_INVALID',
  [ErrorCode.ReceiptItemRematchUnitMismatch]: 'errors.RECEIPT_ITEM_REMATCH_UNIT_MISMATCH',
  [ErrorCode.ReceiptLineMatchRejected]: 'errors.RECEIPT_LINE_MATCH_REJECTED',
  [ErrorCode.ReceiptUploadTooLarge]: 'errors.RECEIPT_UPLOAD_TOO_LARGE',
  [ErrorCode.QualityRequiresLogin]: 'errors.QUALITY_REQUIRES_LOGIN',
  [ErrorCode.QualityStarsOutOfRange]: 'errors.QUALITY_STARS_OUT_OF_RANGE',
  [ErrorCode.ReviewRequiresLogin]: 'errors.REVIEW_REQUIRES_LOGIN',
  [ErrorCode.ReviewRequiresRating]: 'errors.REVIEW_REQUIRES_RATING',
  [ErrorCode.ReviewTextEmpty]: 'errors.REVIEW_TEXT_EMPTY',
  [ErrorCode.ReviewTextTooLong]: 'errors.REVIEW_TEXT_TOO_LONG',
  [ErrorCode.FlagRequiresLogin]: 'errors.FLAG_REQUIRES_LOGIN',
  [ErrorCode.FlagRecordNotFound]: 'errors.FLAG_RECORD_NOT_FOUND',
  [ErrorCode.ModerationRequiresRole]: 'errors.MODERATION_REQUIRES_ROLE',
  [ErrorCode.ModerationRecordNotFound]: 'errors.MODERATION_RECORD_NOT_FOUND',
  [ErrorCode.ModerationObservationNotFound]: 'errors.MODERATION_OBSERVATION_NOT_FOUND',
  [ErrorCode.ModerationUserNotFound]: 'errors.MODERATION_USER_NOT_FOUND',
  [ErrorCode.ModerationProductMergeSame]: 'errors.MODERATION_PRODUCT_MERGE_SAME',
  [ErrorCode.ModerationProductRenameInvalid]: 'errors.MODERATION_PRODUCT_RENAME_INVALID',
  [ErrorCode.ModerationProductMergeInvalid]: 'errors.MODERATION_PRODUCT_MERGE_INVALID',
  [ErrorCode.ModerationProductMergeScopeMismatch]: 'errors.MODERATION_PRODUCT_MERGE_SCOPE_MISMATCH',
  [ErrorCode.ModerationProductMergeNoticeLotConflict]:
    'errors.MODERATION_PRODUCT_MERGE_NOTICE_LOT_CONFLICT',
  [ErrorCode.ModerationProductMergeUnitMismatch]: 'errors.MODERATION_PRODUCT_MERGE_UNIT_MISMATCH',
  [ErrorCode.NoticeNotFound]: 'errors.NOTICE_NOT_FOUND',
  [ErrorCode.NoticeMatchesRequireLogin]: 'errors.NOTICE_MATCHES_REQUIRE_LOGIN',
  [ErrorCode.NoticeTitleRequired]: 'errors.NOTICE_TITLE_REQUIRED',
  [ErrorCode.NoticeTitleTooLong]: 'errors.NOTICE_TITLE_TOO_LONG',
  [ErrorCode.NoticeBodyRequired]: 'errors.NOTICE_BODY_REQUIRED',
  [ErrorCode.NoticeBodyTooLong]: 'errors.NOTICE_BODY_TOO_LONG',
  [ErrorCode.NoticeSourceRequired]: 'errors.NOTICE_SOURCE_REQUIRED',
  [ErrorCode.NoticeSourceInvalid]: 'errors.NOTICE_SOURCE_INVALID',
  [ErrorCode.NoticeLinkRequired]: 'errors.NOTICE_LINK_REQUIRED',
  [ErrorCode.NoticeLinkInvalid]: 'errors.NOTICE_LINK_INVALID',
  [ErrorCode.NoticeSeverityInvalid]: 'errors.NOTICE_SEVERITY_INVALID',
  [ErrorCode.NoticeValidityInvalid]: 'errors.NOTICE_VALIDITY_INVALID',
  [ErrorCode.NoticeValidityExpired]: 'errors.NOTICE_VALIDITY_EXPIRED',
  [ErrorCode.NoticeValidityNotStarted]: 'errors.NOTICE_VALIDITY_NOT_STARTED',
  [ErrorCode.NoticeLotTooLong]: 'errors.NOTICE_LOT_TOO_LONG',
  [ErrorCode.NoticeStateInvalid]: 'errors.NOTICE_STATE_INVALID',
  [ErrorCode.NoticeWithdrawReasonRequired]: 'errors.NOTICE_WITHDRAW_REASON_REQUIRED',
  [ErrorCode.LeafletNotFound]: 'errors.LEAFLET_NOT_FOUND',
  [ErrorCode.LeafletItemNotFound]: 'errors.LEAFLET_ITEM_NOT_FOUND',
  [ErrorCode.LeafletStateInvalid]: 'errors.LEAFLET_STATE_INVALID',
  [ErrorCode.LeafletFileInvalid]: 'errors.LEAFLET_FILE_INVALID',
  [ErrorCode.LeafletHeaderIncomplete]: 'errors.LEAFLET_HEADER_INCOMPLETE',
  [ErrorCode.LeafletExpired]: 'errors.LEAFLET_EXPIRED',
  [ErrorCode.LeafletItemsPending]: 'errors.LEAFLET_ITEMS_PENDING',
  [ErrorCode.LeafletItemIncomplete]: 'errors.LEAFLET_ITEM_INCOMPLETE',
  [ErrorCode.LeafletAnnouncementDuplicate]: 'errors.LEAFLET_ANNOUNCEMENT_DUPLICATE',
  [ErrorCode.LeafletItemProductScope]: 'errors.LEAFLET_ITEM_PRODUCT_SCOPE',
  [ErrorCode.LeafletItemProductConflict]: 'errors.LEAFLET_ITEM_PRODUCT_CONFLICT',
  [ErrorCode.LeafletSourceInvalid]: 'errors.LEAFLET_SOURCE_INVALID',
  [ErrorCode.LeafletSourceNotFound]: 'errors.LEAFLET_SOURCE_NOT_FOUND',
  [ErrorCode.LeafletRequiresAdmin]: 'errors.LEAFLET_REQUIRES_ADMIN',
  [ErrorCode.LeafletReasonRequired]: 'errors.LEAFLET_REASON_REQUIRED',
  [ErrorCode.AnnouncementNotFound]: 'errors.ANNOUNCEMENT_NOT_FOUND',
  [ErrorCode.FeedbackRequiresLogin]: 'errors.FEEDBACK_REQUIRES_LOGIN',
  [ErrorCode.FeedbackRequiresAdmin]: 'errors.FEEDBACK_REQUIRES_ADMIN',
  [ErrorCode.FeedbackTypeRequired]: 'errors.FEEDBACK_TYPE_REQUIRED',
  [ErrorCode.FeedbackSubjectInvalid]: 'errors.FEEDBACK_SUBJECT_INVALID',
  [ErrorCode.FeedbackBodyRequired]: 'errors.FEEDBACK_BODY_REQUIRED',
  [ErrorCode.FeedbackBodyTooLong]: 'errors.FEEDBACK_BODY_TOO_LONG',
  [ErrorCode.FeedbackRatingCommentTooLong]: 'errors.FEEDBACK_RATING_COMMENT_TOO_LONG',
  [ErrorCode.FeedbackBlockReasonRequired]: 'errors.FEEDBACK_BLOCK_REASON_REQUIRED',
  [ErrorCode.FeedbackNotFound]: 'errors.FEEDBACK_NOT_FOUND',
  [ErrorCode.FeedbackMessageNotFound]: 'errors.FEEDBACK_MESSAGE_NOT_FOUND',
  [ErrorCode.FeedbackThreadClosed]: 'errors.FEEDBACK_THREAD_CLOSED',
  [ErrorCode.FeedbackUnavailable]: 'errors.FEEDBACK_UNAVAILABLE',
  [ErrorCode.FeedbackRateLimited]: 'errors.FEEDBACK_RATE_LIMITED',
  [ErrorCode.InvalidChallenge]: 'errors.INVALID_CHALLENGE',
  [ErrorCode.SessionExpired]: 'errors.SESSION_EXPIRED',
  [ErrorCode.LocaleRequiresLogin]: 'errors.LOCALE_REQUIRES_LOGIN',
  [ErrorCode.LocaleUnsupported]: 'errors.LOCALE_UNSUPPORTED',
  [ErrorCode.ProfileRequiresLogin]: 'errors.PROFILE_REQUIRES_LOGIN',
  [ErrorCode.ProfileNameTooLong]: 'errors.PROFILE_NAME_TOO_LONG',
  [ErrorCode.ProfileDisplayNameTooLong]: 'errors.PROFILE_DISPLAY_NAME_TOO_LONG',
  [ErrorCode.ProfilePhoneInvalid]: 'errors.PROFILE_PHONE_INVALID',
  [ErrorCode.ProfileEmailInvalid]: 'errors.PROFILE_EMAIL_INVALID',
  [ErrorCode.AvatarRequiresLogin]: 'errors.AVATAR_REQUIRES_LOGIN',
  [ErrorCode.EmailChangeRequiresLogin]: 'errors.EMAIL_CHANGE_REQUIRES_LOGIN',
  [ErrorCode.EmailChangeSameAddress]: 'errors.EMAIL_CHANGE_SAME_ADDRESS',
  [ErrorCode.EmailChangeInvalidChallenge]: 'errors.EMAIL_CHANGE_INVALID_CHALLENGE',
  [ErrorCode.EmailChangeEmailTaken]: 'errors.EMAIL_CHANGE_EMAIL_TAKEN',
  [ErrorCode.AccountGone]: 'errors.ACCOUNT_GONE',
  [ErrorCode.AccountDeleteRequiresLogin]: 'errors.ACCOUNT_DELETE_REQUIRES_LOGIN',
  [ErrorCode.AccountDeleteInvalidChallenge]: 'errors.ACCOUNT_DELETE_INVALID_CHALLENGE',
  [ErrorCode.ContributionsRequireLogin]: 'errors.CONTRIBUTIONS_REQUIRE_LOGIN',
  [ErrorCode.TermsAcceptanceRequired]: 'errors.TERMS_ACCEPTANCE_REQUIRED',
  [ErrorCode.AccountSuspended]: 'errors.ACCOUNT_SUSPENDED',
  [ErrorCode.TooManyRequests]: 'errors.TOO_MANY_REQUESTS',
  [ErrorCode.UomMismatch]: 'errors.UOM_MISMATCH',
  [ErrorCode.ValidationFailed]: 'errors.VALIDATION_FAILED',
  [ErrorCode.ClientVersionTooOld]: 'errors.CLIENT_VERSION_TOO_OLD',
  [ErrorCode.ObservationAlreadySubmittedToday]: 'errors.OBSERVATION_ALREADY_SUBMITTED_TODAY',
  [ErrorCode.ObservationSubmissionIdConflict]: 'errors.OBSERVATION_SUBMISSION_ID_CONFLICT',
  [ErrorCode.ObservationPricesRequired]: 'errors.OBSERVATION_PRICES_REQUIRED',
  [ErrorCode.ObservationDuplicatePriceKind]: 'errors.OBSERVATION_DUPLICATE_PRICE_KIND',
  [ErrorCode.ObservationPriceKindAlreadySubmittedToday]:
    'errors.OBSERVATION_PRICE_KIND_ALREADY_SUBMITTED_TODAY',
  [ErrorCode.ObservationPriceIncomplete]: 'errors.OBSERVATION_PRICE_INCOMPLETE',
  [ErrorCode.ObservationPromoValidityNotAllowed]: 'errors.OBSERVATION_PROMO_VALIDITY_NOT_ALLOWED',
  [ErrorCode.ObservationPromoValidityRangeInvalid]:
    'errors.OBSERVATION_PROMO_VALIDITY_RANGE_INVALID',
  [ErrorCode.ObservationPromoValidFromInFuture]: 'errors.OBSERVATION_PROMO_VALID_FROM_IN_FUTURE',
};

/**
 * Druhy ceny nabízené ve formuláři zápisu — všech pět hodnot `PriceKind`, včetně MULTIBUY
 * (množstevní sleva, `shared/price-entry-form.ts` umí i její pole navíc `multibuyQty`/
 * `multibuyTotal`, docs/datovy-model.md). `availablePriceKinds` (`shared/price-rows.ts`) z týhle
 * množiny navíc vyloučí druhy použité v jiných řádcích jedné dávky.
 */
export const SELECTABLE_PRICE_KINDS: readonly PriceKind[] = [
  PriceKind.Regular,
  PriceKind.Promo,
  PriceKind.ClubCard,
  PriceKind.Clearance,
  PriceKind.Multibuy,
];

/** Druhy uvedení ceny nabízené pro váhové zboží (isVariableWeight) — bez PACKAGE, to je výchozí pro ostatní. */
export const SELECTABLE_VARIABLE_WEIGHT_QUANTITY_BASES: readonly QuantityBasis[] = [
  QuantityBasis.PerKg,
  QuantityBasis.PerL,
  QuantityBasis.PerPiece,
];
