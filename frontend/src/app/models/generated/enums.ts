export const AnnouncementOrigin = {
  Leaflet: 'LEAFLET'
} as const;

export type AnnouncementOrigin = typeof AnnouncementOrigin[keyof typeof AnnouncementOrigin];
/** Publikum, kterému lze zpřístupnit konkrétní pole profilu. */
export const Audience = {
  Friends: 'FRIENDS',
  Public: 'PUBLIC'
} as const;

export type Audience = typeof Audience[keyof typeof Audience];
export const CatalogDataSource = {
  Community: 'COMMUNITY',
  OpenFoodFacts: 'OPEN_FOOD_FACTS'
} as const;

export type CatalogDataSource = typeof CatalogDataSource[keyof typeof CatalogDataSource];
/** Sortiment řetězce. */
export const ChainCategory = {
  Diy: 'DIY',
  Drugstore: 'DRUGSTORE',
  Electronics: 'ELECTRONICS',
  Fashion: 'FASHION',
  Furniture: 'FURNITURE',
  GeneralDiscount: 'GENERAL_DISCOUNT',
  Grocery: 'GROCERY',
  Sport: 'SPORT'
} as const;

export type ChainCategory = typeof ChainCategory[keyof typeof ChainCategory];
/** Formát prodejen. */
export const ChainFormat = {
  Convenience: 'CONVENIENCE',
  Cooperative: 'COOPERATIVE',
  Discount: 'DISCOUNT',
  Franchise: 'FRANCHISE',
  Hypermarket: 'HYPERMARKET',
  Online: 'ONLINE',
  Organic: 'ORGANIC',
  Supermarket: 'SUPERMARKET',
  Wholesale: 'WHOLESALE'
} as const;

export type ChainFormat = typeof ChainFormat[keyof typeof ChainFormat];
/** Stav na trhu — k výběru se nabízí jen ACTIVE, OWNERSHIP_CHANGE a CLOSING. */
export const ChainStatus = {
  Active: 'ACTIVE',
  Closing: 'CLOSING',
  Defunct: 'DEFUNCT',
  OwnershipChange: 'OWNERSHIP_CHANGE',
  Planned: 'PLANNED'
} as const;

export type ChainStatus = typeof ChainStatus[keyof typeof ChainStatus];
export const ChainType = {
  Chain: 'CHAIN',
  FarmShop: 'FARM_SHOP',
  Independent: 'INDEPENDENT',
  Market: 'MARKET',
  Online: 'ONLINE'
} as const;

export type ChainType = typeof ChainType[keyof typeof ChainType];
/** Odkud přišel request — odvozeno server-side z X-Client-Kind, nikdy z inputu. */
export const ClientKind = {
  Android: 'ANDROID',
  Web: 'WEB'
} as const;

export type ClientKind = typeof ClientKind[keyof typeof ClientKind];
export const CodeType = {
  Gtin: 'GTIN',
  Plu: 'PLU',
  StoreInternal: 'STORE_INTERNAL'
} as const;

export type CodeType = typeof CodeType[keyof typeof CodeType];
export const Confidence = {
  High: 'HIGH',
  Low: 'LOW',
  Medium: 'MEDIUM'
} as const;

export type Confidence = typeof Confidence[keyof typeof Confidence];
/**
 * Původ dat záznamu kvůli ODbL (docs/datovy-model.md) — co není OWN, vypadává z „čistého"
 * exportu vlastních dat. Každá tabulka používá jen svou dvojici: zboží OWN/OFF_DERIVED,
 * provozovna OWN/OSM_DERIVED.
 */
export const DataOrigin = {
  OffDerived: 'OFF_DERIVED',
  OsmDerived: 'OSM_DERIVED',
  Own: 'OWN'
} as const;

export type DataOrigin = typeof DataOrigin[keyof typeof DataOrigin];
/**
 * Strojově čitelný kód chyby (docs/lokalizace.md) — jde jen do GraphQL extensions.code, NIKDY
 * do žádného pole typu. Existuje ve schématu čistě proto, aby ho graphql-codegen vygeneroval
 * jako TS konstanty (frontend/codegen.ts, onlyEnums) — frontend nad ním postaví Record<ErrorCode,
 * string>, stejný trik jako PRICE_KIND_LABELS, takže chybějící překlad kódu shodí kompilaci.
 * Musí se shodovat s cz.kvalitacena.exception.ErrorCode (viz backendový test MessageBundleTest).
 */
export const ErrorCode = {
  AccountDeleteInvalidChallenge: 'ACCOUNT_DELETE_INVALID_CHALLENGE',
  AccountDeleteRequiresLogin: 'ACCOUNT_DELETE_REQUIRES_LOGIN',
  AccountGone: 'ACCOUNT_GONE',
  AccountSuspended: 'ACCOUNT_SUSPENDED',
  AnnouncementNotFound: 'ANNOUNCEMENT_NOT_FOUND',
  AvatarRequiresLogin: 'AVATAR_REQUIRES_LOGIN',
  CategoryNotFound: 'CATEGORY_NOT_FOUND',
  ChainChanged: 'CHAIN_CHANGED',
  ChainCountryMismatch: 'CHAIN_COUNTRY_MISMATCH',
  ChainDuplicate: 'CHAIN_DUPLICATE',
  ChainInvalid: 'CHAIN_INVALID',
  ChainNotFound: 'CHAIN_NOT_FOUND',
  ChainRequiresAdmin: 'CHAIN_REQUIRES_ADMIN',
  ClientVersionTooOld: 'CLIENT_VERSION_TOO_OLD',
  CompanyIdInvalid: 'COMPANY_ID_INVALID',
  ContributionsRequireLogin: 'CONTRIBUTIONS_REQUIRE_LOGIN',
  DuplicateGenericProduct: 'DUPLICATE_GENERIC_PRODUCT',
  DuplicateProductCode: 'DUPLICATE_PRODUCT_CODE',
  DuplicateStore: 'DUPLICATE_STORE',
  EmailChangeEmailTaken: 'EMAIL_CHANGE_EMAIL_TAKEN',
  EmailChangeInvalidChallenge: 'EMAIL_CHANGE_INVALID_CHALLENGE',
  EmailChangeRequiresLogin: 'EMAIL_CHANGE_REQUIRES_LOGIN',
  EmailChangeSameAddress: 'EMAIL_CHANGE_SAME_ADDRESS',
  FeedbackBlockReasonRequired: 'FEEDBACK_BLOCK_REASON_REQUIRED',
  FeedbackBodyRequired: 'FEEDBACK_BODY_REQUIRED',
  FeedbackBodyTooLong: 'FEEDBACK_BODY_TOO_LONG',
  FeedbackMessageNotFound: 'FEEDBACK_MESSAGE_NOT_FOUND',
  FeedbackNotFound: 'FEEDBACK_NOT_FOUND',
  FeedbackRateLimited: 'FEEDBACK_RATE_LIMITED',
  FeedbackRatingCommentTooLong: 'FEEDBACK_RATING_COMMENT_TOO_LONG',
  FeedbackRequiresAdmin: 'FEEDBACK_REQUIRES_ADMIN',
  FeedbackRequiresLogin: 'FEEDBACK_REQUIRES_LOGIN',
  FeedbackSubjectInvalid: 'FEEDBACK_SUBJECT_INVALID',
  FeedbackThreadClosed: 'FEEDBACK_THREAD_CLOSED',
  FeedbackTypeRequired: 'FEEDBACK_TYPE_REQUIRED',
  FeedbackUnavailable: 'FEEDBACK_UNAVAILABLE',
  FlagRecordNotFound: 'FLAG_RECORD_NOT_FOUND',
  FlagRequiresLogin: 'FLAG_REQUIRES_LOGIN',
  InvalidChallenge: 'INVALID_CHALLENGE',
  LeafletAnnouncementDuplicate: 'LEAFLET_ANNOUNCEMENT_DUPLICATE',
  LeafletExpired: 'LEAFLET_EXPIRED',
  LeafletFileInvalid: 'LEAFLET_FILE_INVALID',
  LeafletHeaderIncomplete: 'LEAFLET_HEADER_INCOMPLETE',
  LeafletItemsPending: 'LEAFLET_ITEMS_PENDING',
  LeafletItemIncomplete: 'LEAFLET_ITEM_INCOMPLETE',
  LeafletItemNotFound: 'LEAFLET_ITEM_NOT_FOUND',
  LeafletItemProductConflict: 'LEAFLET_ITEM_PRODUCT_CONFLICT',
  LeafletItemProductScope: 'LEAFLET_ITEM_PRODUCT_SCOPE',
  LeafletNotFound: 'LEAFLET_NOT_FOUND',
  LeafletReasonRequired: 'LEAFLET_REASON_REQUIRED',
  LeafletRequiresAdmin: 'LEAFLET_REQUIRES_ADMIN',
  LeafletSourceInvalid: 'LEAFLET_SOURCE_INVALID',
  LeafletSourceNotFound: 'LEAFLET_SOURCE_NOT_FOUND',
  LeafletStateInvalid: 'LEAFLET_STATE_INVALID',
  LocaleRequiresLogin: 'LOCALE_REQUIRES_LOGIN',
  LocaleUnsupported: 'LOCALE_UNSUPPORTED',
  ModerationObservationNotFound: 'MODERATION_OBSERVATION_NOT_FOUND',
  ModerationProductMergeInvalid: 'MODERATION_PRODUCT_MERGE_INVALID',
  ModerationProductMergeNoticeLotConflict: 'MODERATION_PRODUCT_MERGE_NOTICE_LOT_CONFLICT',
  ModerationProductMergeSame: 'MODERATION_PRODUCT_MERGE_SAME',
  ModerationProductMergeScopeMismatch: 'MODERATION_PRODUCT_MERGE_SCOPE_MISMATCH',
  ModerationProductMergeUnitMismatch: 'MODERATION_PRODUCT_MERGE_UNIT_MISMATCH',
  ModerationProductRenameInvalid: 'MODERATION_PRODUCT_RENAME_INVALID',
  ModerationRecordNotFound: 'MODERATION_RECORD_NOT_FOUND',
  ModerationRequiresRole: 'MODERATION_REQUIRES_ROLE',
  ModerationUserNotFound: 'MODERATION_USER_NOT_FOUND',
  NoticeBodyRequired: 'NOTICE_BODY_REQUIRED',
  NoticeBodyTooLong: 'NOTICE_BODY_TOO_LONG',
  NoticeLinkInvalid: 'NOTICE_LINK_INVALID',
  NoticeLinkRequired: 'NOTICE_LINK_REQUIRED',
  NoticeLotTooLong: 'NOTICE_LOT_TOO_LONG',
  NoticeMatchesRequireLogin: 'NOTICE_MATCHES_REQUIRE_LOGIN',
  NoticeNotFound: 'NOTICE_NOT_FOUND',
  NoticeSeverityInvalid: 'NOTICE_SEVERITY_INVALID',
  NoticeSourceInvalid: 'NOTICE_SOURCE_INVALID',
  NoticeSourceRequired: 'NOTICE_SOURCE_REQUIRED',
  NoticeStateInvalid: 'NOTICE_STATE_INVALID',
  NoticeTitleRequired: 'NOTICE_TITLE_REQUIRED',
  NoticeTitleTooLong: 'NOTICE_TITLE_TOO_LONG',
  NoticeValidityExpired: 'NOTICE_VALIDITY_EXPIRED',
  NoticeValidityInvalid: 'NOTICE_VALIDITY_INVALID',
  NoticeValidityNotStarted: 'NOTICE_VALIDITY_NOT_STARTED',
  NoticeWithdrawReasonRequired: 'NOTICE_WITHDRAW_REASON_REQUIRED',
  ObservationAlreadySubmittedToday: 'OBSERVATION_ALREADY_SUBMITTED_TODAY',
  ObservationDuplicatePriceKind: 'OBSERVATION_DUPLICATE_PRICE_KIND',
  ObservationPricesRequired: 'OBSERVATION_PRICES_REQUIRED',
  ObservationPriceIncomplete: 'OBSERVATION_PRICE_INCOMPLETE',
  ObservationPriceKindAlreadySubmittedToday: 'OBSERVATION_PRICE_KIND_ALREADY_SUBMITTED_TODAY',
  ObservationPromoValidityNotAllowed: 'OBSERVATION_PROMO_VALIDITY_NOT_ALLOWED',
  ObservationPromoValidityRangeInvalid: 'OBSERVATION_PROMO_VALIDITY_RANGE_INVALID',
  ObservationPromoValidFromInFuture: 'OBSERVATION_PROMO_VALID_FROM_IN_FUTURE',
  ObservationSubmissionIdConflict: 'OBSERVATION_SUBMISSION_ID_CONFLICT',
  OffProductNotFound: 'OFF_PRODUCT_NOT_FOUND',
  OffUnavailable: 'OFF_UNAVAILABLE',
  PhotoActionRequiresLogin: 'PHOTO_ACTION_REQUIRES_LOGIN',
  PhotoCannotAttachToPhoto: 'PHOTO_CANNOT_ATTACH_TO_PHOTO',
  PhotoCannotAttachToUser: 'PHOTO_CANNOT_ATTACH_TO_USER',
  PhotoDeleteNotOwner: 'PHOTO_DELETE_NOT_OWNER',
  PhotoLimitReached: 'PHOTO_LIMIT_REACHED',
  PhotoNotFound: 'PHOTO_NOT_FOUND',
  PhotoResolutionTooHigh: 'PHOTO_RESOLUTION_TOO_HIGH',
  PhotoTargetRecordNotFound: 'PHOTO_TARGET_RECORD_NOT_FOUND',
  PhotoTooLarge: 'PHOTO_TOO_LARGE',
  PhotoUnreadable: 'PHOTO_UNREADABLE',
  PhotoUnsupportedFormat: 'PHOTO_UNSUPPORTED_FORMAT',
  PhotoUpdateNotOwner: 'PHOTO_UPDATE_NOT_OWNER',
  PhotoUploadRequiresLogin: 'PHOTO_UPLOAD_REQUIRES_LOGIN',
  ProductCategoryRequired: 'PRODUCT_CATEGORY_REQUIRED',
  ProductCreateRequiresLogin: 'PRODUCT_CREATE_REQUIRES_LOGIN',
  ProductEditRequiresLogin: 'PRODUCT_EDIT_REQUIRES_LOGIN',
  ProductNameEditSingleLang: 'PRODUCT_NAME_EDIT_SINGLE_LANG',
  ProductNameEmpty: 'PRODUCT_NAME_EMPTY',
  ProductNameLangDuplicate: 'PRODUCT_NAME_LANG_DUPLICATE',
  ProductNameLangUnsupported: 'PRODUCT_NAME_LANG_UNSUPPORTED',
  ProductNameRequired: 'PRODUCT_NAME_REQUIRED',
  ProductNotAvailableAtStore: 'PRODUCT_NOT_AVAILABLE_AT_STORE',
  ProductNotFound: 'PRODUCT_NOT_FOUND',
  ProductStoreRequired: 'PRODUCT_STORE_REQUIRED',
  ProductTooManyUnconfirmed: 'PRODUCT_TOO_MANY_UNCONFIRMED',
  ProductUnitBaseRequired: 'PRODUCT_UNIT_BASE_REQUIRED',
  ProfileDisplayNameTooLong: 'PROFILE_DISPLAY_NAME_TOO_LONG',
  ProfileEmailInvalid: 'PROFILE_EMAIL_INVALID',
  ProfileNameTooLong: 'PROFILE_NAME_TOO_LONG',
  ProfilePhoneInvalid: 'PROFILE_PHONE_INVALID',
  ProfileRequiresLogin: 'PROFILE_REQUIRES_LOGIN',
  QualityRequiresLogin: 'QUALITY_REQUIRES_LOGIN',
  QualityStarsOutOfRange: 'QUALITY_STARS_OUT_OF_RANGE',
  ReceiptConsentRequired: 'RECEIPT_CONSENT_REQUIRED',
  ReceiptCurrencyMismatch: 'RECEIPT_CURRENCY_MISMATCH',
  ReceiptDailyLimit: 'RECEIPT_DAILY_LIMIT',
  ReceiptImagesRequired: 'RECEIPT_IMAGES_REQUIRED',
  ReceiptItemLimit: 'RECEIPT_ITEM_LIMIT',
  ReceiptItemRematchInvalid: 'RECEIPT_ITEM_REMATCH_INVALID',
  ReceiptItemRematchUnitMismatch: 'RECEIPT_ITEM_REMATCH_UNIT_MISMATCH',
  ReceiptLineAlreadyConfirmed: 'RECEIPT_LINE_ALREADY_CONFIRMED',
  ReceiptLineConfirmFailed: 'RECEIPT_LINE_CONFIRM_FAILED',
  ReceiptLineMatchRejected: 'RECEIPT_LINE_MATCH_REJECTED',
  ReceiptLineNotFound: 'RECEIPT_LINE_NOT_FOUND',
  ReceiptLineNotMatched: 'RECEIPT_LINE_NOT_MATCHED',
  ReceiptLineNotProduct: 'RECEIPT_LINE_NOT_PRODUCT',
  ReceiptLinePriceMissing: 'RECEIPT_LINE_PRICE_MISSING',
  ReceiptNotFound: 'RECEIPT_NOT_FOUND',
  ReceiptNotProcessed: 'RECEIPT_NOT_PROCESSED',
  ReceiptPurchaseTimeInFuture: 'RECEIPT_PURCHASE_TIME_IN_FUTURE',
  ReceiptPurchaseTimeRequired: 'RECEIPT_PURCHASE_TIME_REQUIRED',
  ReceiptRequiresLogin: 'RECEIPT_REQUIRES_LOGIN',
  ReceiptResultInvalid: 'RECEIPT_RESULT_INVALID',
  ReceiptStoreRequired: 'RECEIPT_STORE_REQUIRED',
  ReceiptTooManyImages: 'RECEIPT_TOO_MANY_IMAGES',
  ReceiptUploadTooLarge: 'RECEIPT_UPLOAD_TOO_LARGE',
  ReviewRequiresLogin: 'REVIEW_REQUIRES_LOGIN',
  ReviewRequiresRating: 'REVIEW_REQUIRES_RATING',
  ReviewTextEmpty: 'REVIEW_TEXT_EMPTY',
  ReviewTextTooLong: 'REVIEW_TEXT_TOO_LONG',
  SessionExpired: 'SESSION_EXPIRED',
  StoreCityEmpty: 'STORE_CITY_EMPTY',
  StoreCityRequired: 'STORE_CITY_REQUIRED',
  StoreCountryEditRequiresTrust: 'STORE_COUNTRY_EDIT_REQUIRES_TRUST',
  StoreCreateRequiresLogin: 'STORE_CREATE_REQUIRES_LOGIN',
  StoreDataOriginInvalid: 'STORE_DATA_ORIGIN_INVALID',
  StoreEditRequiresLogin: 'STORE_EDIT_REQUIRES_LOGIN',
  StoreNameEmpty: 'STORE_NAME_EMPTY',
  StoreNameRequired: 'STORE_NAME_REQUIRED',
  StoreNotFound: 'STORE_NOT_FOUND',
  StoreOsmOriginRequiresRef: 'STORE_OSM_ORIGIN_REQUIRES_REF',
  StoreUrlInvalid: 'STORE_URL_INVALID',
  TermsAcceptanceRequired: 'TERMS_ACCEPTANCE_REQUIRED',
  TooManyRequests: 'TOO_MANY_REQUESTS',
  UnsupportedCountry: 'UNSUPPORTED_COUNTRY',
  UomMismatch: 'UOM_MISMATCH',
  ValidationFailed: 'VALIDATION_FAILED'
} as const;

export type ErrorCode = typeof ErrorCode[keyof typeof ErrorCode];
export const ExternalLinkKind = {
  ENumbers: 'E_NUMBERS',
  OpenFoodFacts: 'OPEN_FOOD_FACTS'
} as const;

export type ExternalLinkKind = typeof ExternalLinkKind[keyof typeof ExternalLinkKind];
/** Kdo zprávu napsal — správce vystupuje jen jako role, ne jako konkrétní účet. */
export const FeedbackAuthorKind = {
  Admin: 'ADMIN',
  User: 'USER'
} as const;

export type FeedbackAuthorKind = typeof FeedbackAuthorKind[keyof typeof FeedbackAuthorKind];
export const FeedbackRatingValue = {
  Down: 'DOWN',
  Up: 'UP'
} as const;

export type FeedbackRatingValue = typeof FeedbackRatingValue[keyof typeof FeedbackRatingValue];
/** Stav vlákna: NEW (správce ještě nečetl), READ, ANSWERED, RESOLVED, CLOSED (už se nepíše). */
export const FeedbackThreadStatus = {
  Answered: 'ANSWERED',
  Closed: 'CLOSED',
  New: 'NEW',
  Read: 'READ',
  Resolved: 'RESOLVED'
} as const;

export type FeedbackThreadStatus = typeof FeedbackThreadStatus[keyof typeof FeedbackThreadStatus];
/** Typ vlákna zpětné vazby — jen k roztřídění. */
export const FeedbackThreadType = {
  Bug: 'BUG',
  Idea: 'IDEA',
  Praise: 'PRAISE',
  Question: 'QUESTION'
} as const;

export type FeedbackThreadType = typeof FeedbackThreadType[keyof typeof FeedbackThreadType];
/** Výsledek moderátorského přezkumu nahlášeného záznamu (docs/reputace.md, 'Moderace'). */
export const FlagResolution = {
  /** Nahlášení bylo neopodstatněné — hidden_at cíle se vrátí na NULL. */
  Dismissed: 'DISMISSED',
  /** Nahlášení bylo oprávněné — cíl zůstává (nebo se nově nastaví) skrytý. */
  Upheld: 'UPHELD'
} as const;

export type FlagResolution = typeof FlagResolution[keyof typeof FlagResolution];
export const GeoSource = {
  /** Souřadnice zadal/potvrdil uživatel (ručně, nebo výběrem geokódovaného kandidáta). */
  Community: 'COMMUNITY',
  /** Souřadnice převzaté z OpenStreetMap Nominatim — jen lat/lon a osm_ref, nic dalšího z OSM. */
  Osm: 'OSM'
} as const;

export type GeoSource = typeof GeoSource[keyof typeof GeoSource];
export const LeafletFetchKind = {
  /** Stálá URL aktuálního letáku. */
  DirectPdf: 'DIRECT_PDF',
  /** Stránka s odkazy na letáky, odkazy podle linkPattern. */
  IndexPage: 'INDEX_PAGE'
} as const;

export type LeafletFetchKind = typeof LeafletFetchKind[keyof typeof LeafletFetchKind];
export const LeafletItemStatus = {
  Approved: 'APPROVED',
  Pending: 'PENDING',
  Skipped: 'SKIPPED'
} as const;

export type LeafletItemStatus = typeof LeafletItemStatus[keyof typeof LeafletItemStatus];
export const LeafletStatus = {
  Approved: 'APPROVED',
  Failed: 'FAILED',
  Processing: 'PROCESSING',
  Queued: 'QUEUED',
  Recognized: 'RECOGNIZED',
  Rejected: 'REJECTED'
} as const;

export type LeafletStatus = typeof LeafletStatus[keyof typeof LeafletStatus];
export const NetContentUom = {
  G: 'G',
  Kg: 'KG',
  L: 'L',
  Ml: 'ML',
  Pcs: 'PCS'
} as const;

export type NetContentUom = typeof NetContentUom[keyof typeof NetContentUom];
/** Druh upozornění ke zboží (docs/upozorneni.md, „Druhy a sentiment“). */
export const NoticeKind = {
  /** Nález SZPI/SVS/ČOI. */
  AuthorityFinding: 'AUTHORITY_FINDING',
  /** Ocenění kvality (Klasa, Regionální potravina). */
  Award: 'AWARD',
  /** Stažení z prodeje, výzva k vrácení. */
  Recall: 'RECALL',
  /** Propadlo ve srovnávacím testu. */
  TestNegative: 'TEST_NEGATIVE',
  /** Vítěz nebo dobrý výsledek srovnávacího testu. */
  TestPositive: 'TEST_POSITIVE'
} as const;

export type NoticeKind = typeof NoticeKind[keyof typeof NoticeKind];
export const NoticeLinkStatus = {
  Confirmed: 'CONFIRMED',
  Suggested: 'SUGGESTED'
} as const;

export type NoticeLinkStatus = typeof NoticeLinkStatus[keyof typeof NoticeLinkStatus];
/** Jak vznikla vazba nálezu na zboží — automaticky potvrzená smí být jen EAN_EXACT. */
export const NoticeMatchMethod = {
  /** Shoda značky a modelu — jen návrh. */
  BrandModel: 'BRAND_MODEL',
  /** Přesná shoda EAN, který výslovně uvádí zdroj. */
  EanExact: 'EAN_EXACT',
  /** Podobnost názvu (pg_trgm) — jen návrh. */
  Fuzzy: 'FUZZY',
  /** Přidal moderátor. */
  Manual: 'MANUAL'
} as const;

export type NoticeMatchMethod = typeof NoticeMatchMethod[keyof typeof NoticeMatchMethod];
export const NoticeOrigin = {
  Agent: 'AGENT',
  Moderator: 'MODERATOR'
} as const;

export type NoticeOrigin = typeof NoticeOrigin[keyof typeof NoticeOrigin];
export const NoticeSentiment = {
  Negative: 'NEGATIVE',
  Positive: 'POSITIVE'
} as const;

export type NoticeSentiment = typeof NoticeSentiment[keyof typeof NoticeSentiment];
/** HIGH = nejíst/nepoužívat, vrátit — jen u RECALL. */
export const NoticeSeverity = {
  High: 'HIGH',
  Info: 'INFO'
} as const;

export type NoticeSeverity = typeof NoticeSeverity[keyof typeof NoticeSeverity];
export const NoticeStatus = {
  Draft: 'DRAFT',
  Published: 'PUBLISHED',
  Rejected: 'REJECTED',
  Withdrawn: 'WITHDRAWN'
} as const;

export type NoticeStatus = typeof NoticeStatus[keyof typeof NoticeStatus];
export const ObservationStatus = {
  Active: 'ACTIVE',
  Disputed: 'DISPUTED',
  Pending: 'PENDING',
  Rejected: 'REJECTED'
} as const;

export type ObservationStatus = typeof ObservationStatus[keyof typeof ObservationStatus];
/** Proč je nabídka z OpenStreetMap prázdná. */
export const OsmLookupStatus = {
  /** Dotaz proběhl. Prázdné candidates znamenají, že v okolí opravdu nic není. */
  Ok: 'OK',
  /** Služba OpenStreetMap (Overpass/Nominatim) je nedostupná, pomalá, nebo vypnutá konfigurací — nevíme nic. */
  Unavailable: 'UNAVAILABLE'
} as const;

export type OsmLookupStatus = typeof OsmLookupStatus[keyof typeof OsmLookupStatus];
/**
 * Druh fotky (core.media.photo_kind) — nezávislá osa od RecordType (ten říká čí je fotka, tohle
 * co na ní je). ITEM, ne PRODUCT — RecordType.PRODUCT už znamená totéž na jiné ose. Posílá se při
 * uploadu jako parametr kind REST endpointu POST /api/media/{recordType}/{recordId}.
 */
export const PhotoKind = {
  /** Fotka samotného zboží/obalu. */
  Item: 'ITEM',
  /** Fotka etikety — zamýšlený budoucí vstup pro čtení složení/textu z etikety (docs/ai.md). */
  Label: 'LABEL',
  /** Cokoli jiného, včetně fotek provozoven a avatarů (druh nerozlišují, zůstávají na OTHER). */
  Other: 'OTHER'
} as const;

export type PhotoKind = typeof PhotoKind[keyof typeof PhotoKind];
export const PriceKind = {
  Clearance: 'CLEARANCE',
  ClubCard: 'CLUB_CARD',
  Multibuy: 'MULTIBUY',
  Promo: 'PROMO',
  Regular: 'REGULAR'
} as const;

export type PriceKind = typeof PriceKind[keyof typeof PriceKind];
/**
 * Jak zboží vzniklo. RECEIPT = „zboží z účtenky": druhová položka ze zveřejněného nespárovaného
 * řádku účtenky, bez ověřených náležitostí — klient ji kreslí jinak a nabídne dopárování.
 */
export const ProductCreatedVia = {
  /** Založil agent upozornění z úředního nálezu s EAN (docs/upozorneni.md). */
  Agent: 'AGENT',
  /** Založil moderátor schválením akčního letáku (docs/letaky.md). */
  Leaflet: 'LEAFLET',
  Receipt: 'RECEIPT',
  User: 'USER'
} as const;

export type ProductCreatedVia = typeof ProductCreatedVia[keyof typeof ProductCreatedVia];
/** Odkud je předvyplněná hodnota formuláře nového zboží — klient u AI ukáže, že jde o návrh. */
export const ProductDefaultSource = {
  /** Návrh lokálního modelu — jen předvyplnění, uživatel ho má zkontrolovat. */
  Ai: 'AI',
  /** Shoda nejpodobnějšího zboží v katalogu. */
  Catalog: 'CATALOG',
  /** Přímo z řádku účtenky — váhové zboží, gramáž vytištěná v označení. */
  Receipt: 'RECEIPT'
} as const;

export type ProductDefaultSource = typeof ProductDefaultSource[keyof typeof ProductDefaultSource];
export const ProductLookupStatus = {
  Existing: 'EXISTING',
  NotFound: 'NOT_FOUND',
  OffCandidate: 'OFF_CANDIDATE',
  OffUnavailable: 'OFF_UNAVAILABLE'
} as const;

export type ProductLookupStatus = typeof ProductLookupStatus[keyof typeof ProductLookupStatus];
export const ProductScope = {
  Chain: 'CHAIN',
  Global: 'GLOBAL',
  LegacyGlobal: 'LEGACY_GLOBAL',
  Store: 'STORE'
} as const;

export type ProductScope = typeof ProductScope[keyof typeof ProductScope];
export const ProductSort = {
  LastReported: 'LAST_REPORTED',
  Name: 'NAME',
  PriceAsc: 'PRICE_ASC',
  /** 5 = nejlepší, tedy sestupně. */
  Quality: 'QUALITY',
  /** Výchozí — nejvíc potvrzené zboží nahoře (součet agg.price_current.n_obs). */
  ReportCount: 'REPORT_COUNT'
} as const;

export type ProductSort = typeof ProductSort[keyof typeof ProductSort];
export const ProductStatus = {
  Active: 'ACTIVE',
  Draft: 'DRAFT',
  Merged: 'MERGED',
  Rejected: 'REJECTED'
} as const;

export type ProductStatus = typeof ProductStatus[keyof typeof ProductStatus];
/** Pole profilu, pro které lze zvlášť zapnout viditelnost vůči Audience. */
export const ProfileField = {
  Avatar: 'AVATAR',
  ContactEmail: 'CONTACT_EMAIL',
  DisplayName: 'DISPLAY_NAME',
  FirstName: 'FIRST_NAME',
  LastName: 'LAST_NAME',
  Phone: 'PHONE'
} as const;

export type ProfileField = typeof ProfileField[keyof typeof ProfileField];
/**
 * Viditelnost profilu (auth.user_profile.visibility) — výchozí ANONYMOUS, aby si lidé ze
 * setrvačnosti nedávali skutečné jméno (docs/soukromi.md). U PUBLIC/FRIENDS teprve rozhoduje
 * Profile.visibleFields, KTERÁ pole se komu zobrazí.
 */
export const ProfileVisibility = {
  Anonymous: 'ANONYMOUS',
  Friends: 'FRIENDS',
  Public: 'PUBLIC'
} as const;

export type ProfileVisibility = typeof ProfileVisibility[keyof typeof ProfileVisibility];
/**
 * Kdy se vlastní záznam propaguje globálně (docs/datovy-model.md, "Uživatelská vrstva nad
 * globálními daty"; prahy v docs/reputace.md) — jeden zdroj pravdy pro "Moje příspěvky", ať
 * klient neumí zobrazit protichůdný text na dvou různých obrazovkách.
 */
export const PublicationState = {
  /** DRAFT zboží / PENDING obchod — v hledání zatím vidí jen autor, dokud ho nepotvrdí jiní přispěvatelé. */
  AwaitingConfirmations: 'AWAITING_CONFIRMATIONS',
  /** hidden_at != null po nahlášení (core.record_flag) — čeká na přezkum, vidí ho dál jen autor. */
  HiddenAfterFlags: 'HIDDEN_AFTER_FLAGS',
  /** Sloučeno do jiného záznamu (status MERGED) — data žijí u cíle, product(id) vrací rovnou cíl. Starší klient ho ukáže jako PUBLIC. */
  Merged: 'MERGED',
  /** Patch v core.product_user_edit/core.store_user_edit — konsolidační job zatím neběží, vidí ho jen autor. */
  PendingMerge: 'PENDING_MERGE',
  /** Vidí každý (status ACTIVE). */
  Public: 'PUBLIC'
} as const;

export type PublicationState = typeof PublicationState[keyof typeof PublicationState];
export const QuantityBasis = {
  Package: 'PACKAGE',
  PerKg: 'PER_KG',
  PerL: 'PER_L',
  PerPiece: 'PER_PIECE'
} as const;

export type QuantityBasis = typeof QuantityBasis[keyof typeof QuantityBasis];
export const QuantityUnit = {
  Kg: 'KG',
  L: 'L',
  Pcs: 'PCS'
} as const;

export type QuantityUnit = typeof QuantityUnit[keyof typeof QuantityUnit];
export const ReceiptLineStatus = {
  Ignored: 'IGNORED',
  /** Potvrzeno uživatelem (observationId je vyplněné, pokud cena nebyla přeskočena). */
  Matched: 'MATCHED',
  /** Zboží našel server přes kód nebo známé označení — předem zaškrtnuté, cena ještě nezapsaná. */
  Suggested: 'SUGGESTED',
  Unmatched: 'UNMATCHED'
} as const;

export type ReceiptLineStatus = typeof ReceiptLineStatus[keyof typeof ReceiptLineStatus];
/** Skupina seznamu vlastních účtenek (myReceipts). Skupiny se nepřekrývají a dohromady dávají ALL. */
export const ReceiptListFilter = {
  All: 'ALL',
  /** Zpracovaná a spárovaná (PROCESSED + DONE). */
  Done: 'DONE',
  /** Stroj skončil bez řádků (NOT_A_RECEIPT, UNREADABLE, FAILED) — nafotit znovu nebo smazat. */
  Failed: 'FAILED',
  /** Ve frontě nebo ji právě čte stroj (QUEUED, PROCESSING). */
  Processing: 'PROCESSING',
  /** Zpracovaná, ale párování není hotové (processingStatus PROCESSED, reviewStatus ≠ DONE) — čeká na uživatele. */
  ToReview: 'TO_REVIEW'
} as const;

export type ReceiptListFilter = typeof ReceiptListFilter[keyof typeof ReceiptListFilter];
export const ReceiptMatchSource = {
  Code: 'CODE',
  /** Jednoznačná podobnost názvu — jen odhad, klient ho ukáže označený a nezaškrtne předem. */
  Fuzzy: 'FUZZY',
  Label: 'LABEL',
  NewProduct: 'NEW_PRODUCT',
  /**
   * EAN z řádku zná jen Open Food Facts — návrh BEZ zboží (product je null, náhled je v
   * offCandidate). Zboží se založí až potvrzením řádku. Deterministické jako CODE, předem zaškrtnuté.
   */
  Off: 'OFF',
  /** Zveřejněno bez spárování — cena je zapsaná na „zboží z účtenky“ (Product.createdVia RECEIPT). */
  ReceiptItem: 'RECEIPT_ITEM',
  User: 'USER'
} as const;

export type ReceiptMatchSource = typeof ReceiptMatchSource[keyof typeof ReceiptMatchSource];
/** Kdo účtenku přečetl. */
export const ReceiptOrigin = {
  /** Elektronická, přečetl ji klient — obrázky nemá a nikdy neměla. */
  Electronic: 'ELECTRONIC',
  /** Nafocená, čte ji stroj provozovatele. */
  Photo: 'PHOTO'
} as const;

export type ReceiptOrigin = typeof ReceiptOrigin[keyof typeof ReceiptOrigin];
/** Stav strojového zpracování účtenky (worker, docs/ai.md). */
export const ReceiptProcessingStatus = {
  Failed: 'FAILED',
  /** Obrázek účtenka není. */
  NotAReceipt: 'NOT_A_RECEIPT',
  Processed: 'PROCESSED',
  Processing: 'PROCESSING',
  Queued: 'QUEUED',
  /** Účtenka, ale nečitelná — nafotit znovu. */
  Unreadable: 'UNREADABLE'
} as const;

export type ReceiptProcessingStatus = typeof ReceiptProcessingStatus[keyof typeof ReceiptProcessingStatus];
/** Kam došel uživatel s párováním. */
export const ReceiptReviewStatus = {
  Done: 'DONE',
  InProgress: 'IN_PROGRESS',
  Pending: 'PENDING'
} as const;

export type ReceiptReviewStatus = typeof ReceiptReviewStatus[keyof typeof ReceiptReviewStatus];
/** Kontrolní součet workeru: součet položek proti vytištěnému „Celkem“. */
export const ReceiptSumStatus = {
  Match: 'MATCH',
  Mismatch: 'MISMATCH',
  /** Celkem se nenašlo, nebo účtenku zpracovala starší verze. */
  Unknown: 'UNKNOWN'
} as const;

export type ReceiptSumStatus = typeof ReceiptSumStatus[keyof typeof ReceiptSumStatus];
export const RecordType = {
  /** Nahlašovaný typ pro flagRecord — core.media samo nese jen PRODUCT/STORE (čí je fotka). */
  Photo: 'PHOTO',
  Product: 'PRODUCT',
  /** Nahlašovaný typ pro TEXT recenze (core.product_review.text), ne pro hodnocení samotné ani autora. */
  Review: 'REVIEW',
  Store: 'STORE'
} as const;

export type RecordType = typeof RecordType[keyof typeof RecordType];
/** Přesnost počtu prodejen: ze zdroje, alespoň, přibližně. */
export const StoreCountQualifier = {
  Approx: 'APPROX',
  Exact: 'EXACT',
  Min: 'MIN'
} as const;

export type StoreCountQualifier = typeof StoreCountQualifier[keyof typeof StoreCountQualifier];
export const UnitBase = {
  Count: 'COUNT',
  Mass: 'MASS',
  Volume: 'VOLUME'
} as const;

export type UnitBase = typeof UnitBase[keyof typeof UnitBase];