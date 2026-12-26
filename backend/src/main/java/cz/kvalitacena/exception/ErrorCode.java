package cz.kvalitacena.exception;

import lombok.Getter;

/**
 * Strojově čitelný kód doménové chyby — jde do GraphQL {@code extensions.code} i do REST
 * {@code ProblemDetail.properties.code}. {@link #messageKey} ukazuje do
 * {@code messages/errors.properties} (a jazykových variant), odkud se dotahuje lokalizovaný
 * text pro pole {@code message} (ten je jen fallback, viz {@link AppException}).
 *
 * <p>Stejné hodnoty nese i {@code enum ErrorCode} ve {@code schema.graphqls} — synchronizaci
 * hlídá backendový test (viz plán, fáze 4.1). Frontend si nad ním díky tomu postaví vlastní
 * {@code Record<ErrorCode, string>} stejným trikem jako {@code PRICE_KIND_LABELS}.
 */
@Getter
public enum ErrorCode {

  // --- katalog: nenalezeno
  PRODUCT_NOT_FOUND("error.product.notFound"),
  STORE_NOT_FOUND("error.store.notFound"),
  CATEGORY_NOT_FOUND("error.category.notFound"),
  CHAIN_NOT_FOUND("error.chain.notFound"),
  CHAIN_REQUIRES_ADMIN("error.chain.requiresAdmin"),
  CHAIN_DUPLICATE("error.chain.duplicate"),
  CHAIN_INVALID("error.chain.invalid"),
  CHAIN_CHANGED("error.chain.changed"),
  CHAIN_COUNTRY_MISMATCH("error.chain.countryMismatch"),

  // --- katalog: validace založení/úpravy zboží
  PRODUCT_NAME_REQUIRED("error.product.nameRequired"),
  PRODUCT_NAME_EMPTY("error.product.nameEmpty"),
  // Vícejazyčný název (docs/lokalizace.md) — jazyk mimo app.i18n.supported-locales by appka
  // nikdy nikomu neukázala, takže se odmítne při zápisu, ne až při čtení.
  PRODUCT_NAME_LANG_UNSUPPORTED("error.product.nameLangUnsupported"),
  PRODUCT_NAME_LANG_DUPLICATE("error.product.nameLangDuplicate"),
  // Osobní patch nese jeden jazyk (core.product_user_edit.name_lang) — přepsat cizí názvy
  // ve dvou jazycích naráz nejde, doplnit chybějící libovolně mnoho ano.
  PRODUCT_NAME_EDIT_SINGLE_LANG("error.product.nameEditSingleLang"),
  PRODUCT_CATEGORY_REQUIRED("error.product.categoryRequired"),
  PRODUCT_UNIT_BASE_REQUIRED("error.product.unitBaseRequired"),
  PRODUCT_STORE_REQUIRED("error.product.storeRequired"),
  PRODUCT_TOO_MANY_UNCONFIRMED("error.product.tooManyUnconfirmed"),
  PRODUCT_NOT_AVAILABLE_AT_STORE("error.product.notAvailableAtStore"),
  OFF_PRODUCT_NOT_FOUND("error.off.productNotFound"),
  OFF_UNAVAILABLE("error.off.unavailable"),

  // --- katalog: validace založení/úpravy obchodu
  STORE_NAME_REQUIRED("error.store.nameRequired"),
  STORE_NAME_EMPTY("error.store.nameEmpty"),
  STORE_CITY_REQUIRED("error.store.cityRequired"),
  STORE_CITY_EMPTY("error.store.cityEmpty"),
  STORE_URL_INVALID("error.store.urlInvalid"),
  COMPANY_ID_INVALID("error.store.companyIdInvalid"),
  UNSUPPORTED_COUNTRY("error.store.unsupportedCountry"),
  // Country má na rozdíl od zbytku updateStore tvrdý dopad na měnu/IČO pro VŠECHNY uživatele
  // (docs/lokalizace.md, "Country selector v UI") — proto zapisuje přímo do core.store a
  // vyžaduje TrustLevelService.isTrusted, ne obyčejné přihlášení jako ostatní pole.
  STORE_COUNTRY_EDIT_REQUIRES_TRUST("error.store.countryEditRequiresTrust"),

  // --- katalog: přihlášení vyžadováno
  PRODUCT_CREATE_REQUIRES_LOGIN("error.product.createRequiresLogin"),
  PRODUCT_EDIT_REQUIRES_LOGIN("error.product.editRequiresLogin"),
  STORE_CREATE_REQUIRES_LOGIN("error.store.createRequiresLogin"),
  STORE_EDIT_REQUIRES_LOGIN("error.store.editRequiresLogin"),

  // --- katalog: duplicity
  DUPLICATE_PRODUCT_CODE("error.duplicate.productCode"),
  DUPLICATE_GENERIC_PRODUCT("error.duplicate.genericProduct"),
  DUPLICATE_STORE("error.duplicate.store"),

  // --- katalog: původ dat (ODbL)
  STORE_OSM_ORIGIN_REQUIRES_REF("error.store.osmOriginRequiresRef"),
  STORE_DATA_ORIGIN_INVALID("error.store.dataOriginInvalid"),

  // --- fotky
  PHOTO_UPLOAD_REQUIRES_LOGIN("error.photo.uploadRequiresLogin"),
  PHOTO_ACTION_REQUIRES_LOGIN("error.photo.actionRequiresLogin"),
  PHOTO_CANNOT_ATTACH_TO_PHOTO("error.photo.cannotAttachToPhoto"),
  // Avatar profilu jde jen přes dedikovaný POST /api/media/user/avatar (MediaService.uploadAvatar) —
  // obecný upload nesmí umožnit nahrát fotku pod cizí user_id.
  PHOTO_CANNOT_ATTACH_TO_USER("error.photo.cannotAttachToUser"),
  PHOTO_LIMIT_REACHED("error.photo.limitReached"),          // {0} = max fotek na záznam
  PHOTO_DELETE_NOT_OWNER("error.photo.deleteNotOwner"),
  PHOTO_UPDATE_NOT_OWNER("error.photo.updateNotOwner"),
  PHOTO_NOT_FOUND("error.photo.notFound"),
  PHOTO_TARGET_RECORD_NOT_FOUND("error.photo.targetRecordNotFound"),
  PHOTO_TOO_LARGE("error.photo.tooLarge"),
  PHOTO_UNSUPPORTED_FORMAT("error.photo.unsupportedFormat"),
  PHOTO_UNREADABLE("error.photo.unreadable"),
  PHOTO_RESOLUTION_TOO_HIGH("error.photo.resolutionTooHigh"),

  // --- účtenky (docs/datovy-model.md, „Účtenky")
  RECEIPT_REQUIRES_LOGIN("error.receipt.requiresLogin"),
  RECEIPT_NOT_FOUND("error.receipt.notFound"),
  RECEIPT_LINE_NOT_FOUND("error.receipt.lineNotFound"),
  RECEIPT_CONSENT_REQUIRED("error.receipt.consentRequired"),   // {0} = aktuální verze souhlasu
  RECEIPT_IMAGES_REQUIRED("error.receipt.imagesRequired"),
  RECEIPT_TOO_MANY_IMAGES("error.receipt.tooManyImages"),   // {0} = max obrázků
  RECEIPT_DAILY_LIMIT("error.receipt.dailyLimit"),   // {0} = max účtenek za den
  RECEIPT_NOT_PROCESSED("error.receipt.notProcessed"),
  RECEIPT_STORE_REQUIRED("error.receipt.storeRequired"),
  RECEIPT_CURRENCY_MISMATCH("error.receipt.currencyMismatch"),   // {0} = měna účtenky, {1} = měna obchodu
  RECEIPT_PURCHASE_TIME_REQUIRED("error.receipt.purchaseTimeRequired"),
  RECEIPT_PURCHASE_TIME_IN_FUTURE("error.receipt.purchaseTimeInFuture"),
  RECEIPT_LINE_PRICE_MISSING("error.receipt.linePriceMissing"),
  RECEIPT_LINE_NOT_MATCHED("error.receipt.lineNotMatched"),
  RECEIPT_RESULT_INVALID("error.receipt.resultInvalid"),
  RECEIPT_LINE_ALREADY_CONFIRMED("error.receipt.lineAlreadyConfirmed"),
  RECEIPT_LINE_CONFIRM_FAILED("error.receipt.lineConfirmFailed"),
  RECEIPT_ITEM_LIMIT("error.receipt.itemLimit"),   // {0} = app.receipt.max-open-items
  RECEIPT_LINE_NOT_PRODUCT("error.receipt.lineNotProduct"),
  RECEIPT_ITEM_REMATCH_INVALID("error.receipt.itemRematchInvalid"),
  RECEIPT_ITEM_REMATCH_UNIT_MISMATCH("error.receipt.itemRematchUnitMismatch"),
  RECEIPT_LINE_MATCH_REJECTED("error.receipt.lineMatchRejected"),
  RECEIPT_UPLOAD_TOO_LARGE("error.receipt.uploadTooLarge"),   // spring.servlet.multipart.max-request-size

  // --- cenové observace
  // uq_price_observation_submitter_kind_per_day — 1 záznam/uživatel/produkt/obchod/druh ceny/den
  // (hrubá síla na spamování nefunguje, docs/reputace.md), viz PriceObservationService.submit().
  // Jen pojistka pro pád na unikátním indexu (DataIntegrityViolationException) — druh ceny tam
  // už nejde zjistit, transakce je abortovaná. Souběžné zápisy řadí za sebe advisory zámky, takže
  // kolizi běžně hlásí OBSERVATION_PRICE_KIND_ALREADY_SUBMITTED_TODAY, s druhem ceny v {0}.
  OBSERVATION_ALREADY_SUBMITTED_TODAY("error.observation.alreadySubmittedToday"),
  // clientSubmissionId už nese zápis jiného účtu — chyba klienta, opakování nepomůže.
  OBSERVATION_SUBMISSION_ID_CONFLICT("error.observation.submissionIdConflict"),
  OBSERVATION_PRICES_REQUIRED("error.observation.pricesRequired"),
  // {0} = PriceKind — duplicita uvnitř jedné dávky, uživatel má opravit formulář hned.
  OBSERVATION_DUPLICATE_PRICE_KIND("error.observation.duplicatePriceKind"),
  // {0} = PriceKind — tenhle druh ceny už dnes u tohohle zboží/obchodu zapsal, má přijít zítra.
  OBSERVATION_PRICE_KIND_ALREADY_SUBMITTED_TODAY("error.observation.priceKindAlreadySubmittedToday"),
  // {0} = PriceKind — chybí částka (nebo u MULTIBUY qty/total).
  OBSERVATION_PRICE_INCOMPLETE("error.observation.priceIncomplete"),
  // {0} = PriceKind — platnost akce smí mít jen PROMO.
  OBSERVATION_PROMO_VALIDITY_NOT_ALLOWED("error.observation.promoValidityNotAllowed"),
  OBSERVATION_PROMO_VALIDITY_RANGE_INVALID("error.observation.promoValidityRangeInvalid"),
  OBSERVATION_PROMO_VALID_FROM_IN_FUTURE("error.observation.promoValidFromInFuture"),

  // --- kvalita
  QUALITY_REQUIRES_LOGIN("error.quality.requiresLogin"),
  QUALITY_STARS_OUT_OF_RANGE("error.quality.starsOutOfRange"),   // {0} = min, {1} = max

  // --- recenze (core.product_review, text k hodnocení kvality)
  REVIEW_REQUIRES_LOGIN("error.review.requiresLogin"),
  // Text bez hvězdiček nejde založit — hvězdičky se zadávají přes rateProduct.
  REVIEW_REQUIRES_RATING("error.review.requiresRating"),
  REVIEW_TEXT_EMPTY("error.review.textEmpty"),
  REVIEW_TEXT_TOO_LONG("error.review.textTooLong"),   // {0} = max délka

  // --- nahlašování
  FLAG_REQUIRES_LOGIN("error.flag.requiresLogin"),
  FLAG_RECORD_NOT_FOUND("error.flag.recordNotFound"),

  // --- moderace (etapa 1, docs/reputace.md "Moderace") — jen T4, docs/podminky-uziti.md čl. 6-7
  MODERATION_REQUIRES_ROLE("error.moderation.requiresRole"),
  MODERATION_RECORD_NOT_FOUND("error.moderation.recordNotFound"),
  MODERATION_OBSERVATION_NOT_FOUND("error.moderation.observationNotFound"),
  MODERATION_USER_NOT_FOUND("error.moderation.userNotFound"),
  MODERATION_PRODUCT_MERGE_SAME("error.moderation.productMergeSame"),
  MODERATION_PRODUCT_RENAME_INVALID("error.moderation.productRenameInvalid"),
  MODERATION_PRODUCT_MERGE_INVALID("error.moderation.productMergeInvalid"),
  MODERATION_PRODUCT_MERGE_SCOPE_MISMATCH("error.moderation.productMergeScopeMismatch"),
  MODERATION_PRODUCT_MERGE_NOTICE_LOT_CONFLICT("error.moderation.productMergeNoticeLotConflict"),
  MODERATION_PRODUCT_MERGE_UNIT_MISMATCH("error.moderation.productMergeUnitMismatch"),

  // --- upozornění ke zboží (docs/upozorneni.md)
  NOTICE_NOT_FOUND("error.notice.notFound"),
  NOTICE_MATCHES_REQUIRE_LOGIN("error.notice.matchesRequireLogin"),
  NOTICE_TITLE_REQUIRED("error.notice.titleRequired"),
  NOTICE_TITLE_TOO_LONG("error.notice.titleTooLong"),
  NOTICE_BODY_REQUIRED("error.notice.bodyRequired"),
  NOTICE_BODY_TOO_LONG("error.notice.bodyTooLong"),
  NOTICE_SOURCE_REQUIRED("error.notice.sourceRequired"),
  NOTICE_SOURCE_INVALID("error.notice.sourceInvalid"),
  NOTICE_LINK_REQUIRED("error.notice.linkRequired"),
  NOTICE_LINK_INVALID("error.notice.linkInvalid"),
  NOTICE_SEVERITY_INVALID("error.notice.severityInvalid"),
  NOTICE_VALIDITY_INVALID("error.notice.validityInvalid"),
  NOTICE_VALIDITY_EXPIRED("error.notice.validityExpired"),
  NOTICE_VALIDITY_NOT_STARTED("error.notice.validityNotStarted"),
  NOTICE_LOT_TOO_LONG("error.notice.lotTooLong"),
  NOTICE_STATE_INVALID("error.notice.stateInvalid"),
  NOTICE_WITHDRAW_REASON_REQUIRED("error.notice.withdrawReasonRequired"),

  // --- akční letáky (docs/letaky.md)
  LEAFLET_NOT_FOUND("error.leaflet.notFound"),
  LEAFLET_ITEM_NOT_FOUND("error.leaflet.itemNotFound"),
  LEAFLET_STATE_INVALID("error.leaflet.stateInvalid"),
  LEAFLET_FILE_INVALID("error.leaflet.fileInvalid"),
  LEAFLET_HEADER_INCOMPLETE("error.leaflet.headerIncomplete"),
  LEAFLET_EXPIRED("error.leaflet.expired"),
  LEAFLET_ITEMS_PENDING("error.leaflet.itemsPending"),
  LEAFLET_ITEM_INCOMPLETE("error.leaflet.itemIncomplete"),
  LEAFLET_ANNOUNCEMENT_DUPLICATE("error.leaflet.announcementDuplicate"),
  LEAFLET_ITEM_PRODUCT_SCOPE("error.leaflet.itemProductScope"),
  LEAFLET_ITEM_PRODUCT_CONFLICT("error.leaflet.itemProductConflict"),
  LEAFLET_SOURCE_INVALID("error.leaflet.sourceInvalid"),
  LEAFLET_SOURCE_NOT_FOUND("error.leaflet.sourceNotFound"),
  LEAFLET_REQUIRES_ADMIN("error.leaflet.requiresAdmin"),
  LEAFLET_REASON_REQUIRED("error.leaflet.reasonRequired"),
  ANNOUNCEMENT_NOT_FOUND("error.announcement.notFound"),

  // --- zpětná vazba (soukromá vlákna, docs/soukromi.md „Zpětná vazba")
  FEEDBACK_REQUIRES_LOGIN("error.feedback.requiresLogin"),
  FEEDBACK_REQUIRES_ADMIN("error.feedback.requiresAdmin"),
  FEEDBACK_TYPE_REQUIRED("error.feedback.typeRequired"),
  FEEDBACK_SUBJECT_INVALID("error.feedback.subjectInvalid"),        // {0} = min, {1} = max délka
  FEEDBACK_BODY_REQUIRED("error.feedback.bodyRequired"),
  FEEDBACK_BODY_TOO_LONG("error.feedback.bodyTooLong"),             // {0} = max délka
  FEEDBACK_RATING_COMMENT_TOO_LONG("error.feedback.ratingCommentTooLong"), // {0} = max délka
  FEEDBACK_BLOCK_REASON_REQUIRED("error.feedback.blockReasonRequired"),
  FEEDBACK_NOT_FOUND("error.feedback.notFound"),
  FEEDBACK_MESSAGE_NOT_FOUND("error.feedback.messageNotFound"),
  FEEDBACK_THREAD_CLOSED("error.feedback.threadClosed"),
  // Zablokovaná funkce zpětné vazby — text je záměrně neutrální, bez důvodu a délky blokace.
  FEEDBACK_UNAVAILABLE("error.feedback.unavailable"),
  FEEDBACK_RATE_LIMITED("error.feedback.rateLimited"),

  // --- auth
  INVALID_CHALLENGE("error.auth.invalidChallenge"),
  SESSION_EXPIRED("error.auth.sessionExpired"),
  TERMS_ACCEPTANCE_REQUIRED("error.auth.termsAcceptanceRequired"),
  // Pozastavený účet (docs/podminky-uziti.md, "Ukončení a vyloučení") — odmítá se už na OTP,
  // ne až tichým vypadnutím ze SecurityContextu (JwtAuthenticationFilter), jinak by uživatel
  // nevěděl proč se nemůže přihlásit.
  ACCOUNT_SUSPENDED("error.auth.accountSuspended"),

  // --- preference jazyka/země (docs/lokalizace.md)
  LOCALE_REQUIRES_LOGIN("error.locale.requiresLogin"),
  LOCALE_UNSUPPORTED("error.locale.unsupported"),              // {0} = zadaný locale

  // --- profil uživatele (docs/soukromi.md, "Profil uživatele a viditelnost")
  PROFILE_REQUIRES_LOGIN("error.profile.requiresLogin"),
  PROFILE_NAME_TOO_LONG("error.profile.nameTooLong"),           // {0} = max délka
  PROFILE_DISPLAY_NAME_TOO_LONG("error.profile.displayNameTooLong"), // {0} = max délka
  PROFILE_PHONE_INVALID("error.profile.phoneInvalid"),
  PROFILE_EMAIL_INVALID("error.profile.emailInvalid"),
  AVATAR_REQUIRES_LOGIN("error.profile.avatarRequiresLogin"),

  // --- změna přihlašovacího e-mailu (samostatný OTP tok, docs/soukromi.md)
  EMAIL_CHANGE_REQUIRES_LOGIN("error.emailChange.requiresLogin"),
  EMAIL_CHANGE_SAME_ADDRESS("error.emailChange.sameAddress"),
  EMAIL_CHANGE_INVALID_CHALLENGE("error.emailChange.invalidChallenge"),
  EMAIL_CHANGE_EMAIL_TAKEN("error.emailChange.emailTaken"),

  // --- výmaz účtu, GDPR (docs/soukromi.md, "GDPR")
  ACCOUNT_DELETE_REQUIRES_LOGIN("error.accountDelete.requiresLogin"),
  ACCOUNT_DELETE_INVALID_CHALLENGE("error.accountDelete.invalidChallenge"),

  // --- moje příspěvky (výpis vlastní uživatelské vrstvy, docs/datovy-model.md)
  CONTRIBUTIONS_REQUIRE_LOGIN("error.contributions.requiresLogin"),

  // --- obecné
  ACCOUNT_GONE("error.common.accountGone"),
  TOO_MANY_REQUESTS("error.common.tooManyRequests"),
  UOM_MISMATCH("error.netContent.uomMismatch"),               // {0} = uom, {1} = unitBase
  VALIDATION_FAILED("error.common.validationFailed"),
  CLIENT_VERSION_TOO_OLD("error.common.clientVersionTooOld");

  private final String messageKey;

  ErrorCode(String messageKey) {
    this.messageKey = messageKey;
  }
}
