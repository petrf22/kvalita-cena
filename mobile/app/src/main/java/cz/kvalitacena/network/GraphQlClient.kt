package cz.kvalitacena.network

import cz.kvalitacena.BuildConfig
import cz.kvalitacena.auth.AuthRepository
import cz.kvalitacena.crash.AppLog
import cz.kvalitacena.ui.common.normalizeCode
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

internal val STORE_FIELDS = """
  id name street city postalCode country lat lon geoSource ico url chain { id name chainType country }
  verified editedByMe pendingConfirmation
"""

internal val PHOTO_FIELDS = """
  id url thumbnailUrl width height caption mine hidden attribution kind lang
"""

/** Profil uživatele (docs/soukromi.md, "Profil uživatele a viditelnost") — vždy plný pohled vlastníka. */
internal val PROFILE_FIELDS = """
  firstName lastName phone contactEmail loginEmail visibility
  visibleFields { field audience }
  avatar { $PHOTO_FIELDS }
"""

/**
 * Detail vlastního vlákna zpětné vazby — stejný tvar vrací `myFeedbackThread`,
 * `createFeedbackThread` i `replyFeedbackThread`, takže obrazovka po odeslání nemusí nic
 * načítat znovu.
 */
internal val FEEDBACK_THREAD_DETAIL_FIELDS = """
  id type subject status createdAt lastActivityAt canReply
  techInfo { appVersion platform os locale }
  messages { id authorKind body createdAt }
"""

/** Navíc oproti STORE_FIELDS — jen pro detail obchodu, ať se fotky netahají všude, kde se
 * Store objeví (řádky cen, výsledky hledání, ...), stejný vzor jako u produktu. */
internal val STORE_DETAIL_FIELDS = """
  $STORE_FIELDS
  photos { $PHOTO_FIELDS }
"""

internal val CONVERTED_PRICE_FIELDS = "amount currency rateDate"

internal val PRICE_CURRENT_FIELDS = """
  store { $STORE_FIELDS }
  priceKind unitPrice priceAmount nObs nEff lastObservedAt confidence currency promoValidTo
  converted { $CONVERTED_PRICE_FIELDS }
"""

/**
 * Photo/ExternalProductImage mají `url`/`width`/`height` bez defaultu (Dto.kt) — musí se žádat
 * celé, i když je řádek seznamu nepoužije, jinak kotlinx.serialization spadne na
 * `MissingFieldException` (viz `GraphQlFragmentContractTest`).
 *
 * Stojí PŘED [NOTICE_FIELDS] a [PRODUCT_FIELDS], které ho vkládají: top-level `val` se
 * inicializují v pořadí souboru, později deklarovaný fragment by se do šablony vložil jako `null`.
 */
internal val PRODUCT_SUMMARY_FIELDS = """
  id name nameLang
  brand { id name slug }
  category { id name slug path }
  unitBase netContentValue netContentUom isVariableWeight
  isGeneric
  status
  catalogScope createdVia scopeChain { id name chainType } scopeStore { $STORE_FIELDS }
  verified editedByMe
  photos { id url thumbnailUrl width height }
  externalImage { url thumbnailUrl kind lang attribution }
  noticeBadge { sentiment severity }
"""

/**
 * Veřejné upozornění ke zboží (docs/upozorneni.md) — jeden fragment pro detail zboží, výsledek
 * skenu, řádek účtenky i seznam upozornění. Zboží ve vazbě jako [PRODUCT_SUMMARY_FIELDS]
 * (miniatura a název v seznamu); veřejně jsou vazby vždy jen potvrzené.
 */
internal val NOTICE_FIELDS = """
  id kind sentiment severity lang title body sourceUrl sourceName sourcePublishedAt sourceLang
  country official category { id name slug path }
  validFrom validUntil publishedAt
  links { id hasProduct lotText chain { id name chainType country } product { $PRODUCT_SUMMARY_FIELDS } }
"""

/**
 * Upozornění ke zboží přihlášeného uživatele (`myNoticeMatches`) — zboží uživatele jako
 * [PRODUCT_SUMMARY_FIELDS] (miniatura a název v sekci „Týká se tvého zboží"). Stojí za
 * [NOTICE_FIELDS], které vkládá (pořadí inicializace top-level `val`).
 */
internal val OWN_NOTICE_MATCH_FIELDS = """
  matchedAt
  notice { $NOTICE_FIELDS }
  product { $PRODUCT_SUMMARY_FIELDS }
"""

internal val PRODUCT_FIELDS = """
  id name nameLang
  catalogSource catalogAttribution
  externalImage { url thumbnailUrl kind lang attribution }
  brand { id name slug }
  category { id name slug path }
  unitBase netContentValue netContentUom netContentBase piecesInPack isVariableWeight status isGeneric
  catalogScope createdVia scopeChain { id name chainType } scopeStore { $STORE_FIELDS }
  verified editedByMe
  prices { $PRICE_CURRENT_FIELDS }
  photos { $PHOTO_FIELDS }
  noticeBadge { sentiment severity }
  notices { $NOTICE_FIELDS }
"""

/** Název zboží na účtenkách jednoho řetězce/obchodu (core.product_store_label). */
internal val PRODUCT_STORE_LABEL_FIELDS = """
  label chainName storeName lastSeenAt
"""

/**
 * Akce z letáku u zboží (`Product.announcements`, docs/letaky.md). Stojí PŘED
 * [PRODUCT_DETAIL_FIELDS], který ho vkládá (pořadí inicializace top-level `val`).
 */
internal val PRICE_ANNOUNCEMENT_FIELDS = """
  id chain { id name chainType country }
  priceAmount currency priceKind quantityBasis multibuyQty multibuyTotal regularPrice unitPrice
  converted { $CONVERTED_PRICE_FIELDS }
  validFrom validTo origin
"""

/** Navíc oproti PRODUCT_FIELDS — jen pro obrazovku detailu (statistiky, graf, recenze, moje
 * ceny, akce z letáků), aby si to seznam hledání netahal zbytečně. */
internal val PRODUCT_DETAIL_FIELDS = """
  $PRODUCT_FIELDS
  gtin
  names { lang name source editedByMe }
  externalImages { url thumbnailUrl kind lang attribution }
  stats {
    observationCount storeCount lastObservedAt bestPrice bestUnitPrice bestPriceCurrency
    bestPriceConverted { $CONVERTED_PRICE_FIELDS }
    cheapestStore { $STORE_FIELDS }
  }
  quality { average count }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks { kind label url attribution }
  myPrices {
    store { $STORE_FIELDS } priceKind priceAmount unitPrice observedAt currency
    promoValidFrom promoValidTo
    converted { $CONVERTED_PRICE_FIELDS }
  }
  storeLabels { $PRODUCT_STORE_LABEL_FIELDS }
  announcements { $PRICE_ANNOUNCEMENT_FIELDS }
"""

/** Jedna recenze pod zbožím (docs/soukromi.md, "Podepsaná recenze") — text je tu vždy vyplněný. */
internal val PRODUCT_REVIEW_FIELDS = """
  id stars text authorPublicUid authorName createdAt updatedAt mine
"""

/** Veřejná identita přihlášeného uživatele — společné pro me/updateProfile/deleteAvatar. */
internal val VIEWER_FIELDS = """
  publicHandle displayName createdAt trusted country
  profile { $PROFILE_FIELDS }
"""

internal val SEARCH_ITEM_FIELDS = """
  product { $PRODUCT_SUMMARY_FIELDS }
  observationCount bestPrice bestUnitPrice bestPriceObservations lastObservedAt
  qualityAverage qualityCount currency
  converted { $CONVERTED_PRICE_FIELDS }
  convertedUnit { $CONVERTED_PRICE_FIELDS }
  cheapestStore { $STORE_FIELDS }
"""

/**
 * Kdy se vlastní záznam propaguje globálně — jeden fragment pro všechny čtyři sekce "Moje
 * příspěvky" (docs/datovy-model.md, "Uživatelská vrstva nad globálními daty").
 */
internal val PUBLICATION_STATUS_FIELDS = """
  state confirmationsReceived confirmationsRequired verified
"""

/** Řádek účtenky i se spárovaným zbožím (docs/datovy-model.md, „Účtenky"). */
internal val RECEIPT_LINE_FIELDS = """
  id lineNo labelRaw labelDisplay internalCode quantity quantityUnit unitPrice lineTotal discountAmount
  priceKind discountPriceKind status matchSource observationId confirmed skipReason nonProduct suspicious
  product { $PRODUCT_SUMMARY_FIELDS }
  offCandidate { code name nameLang brandName netContentValue netContentUom image { url thumbnailUrl kind lang attribution } sourceUrl attribution }
  notices { $NOTICE_FIELDS }
"""

/** Účtenka bez řádků — pro seznam; detail přidává `lines` (RECEIPT_DETAIL_FIELDS). */
internal val RECEIPT_FIELDS = """
  id processingStatus reviewStatus createdAt processedAt purchasedAt
  storeNameRaw storeAddressRaw storeIcoRaw storeCountryRaw totalAmount currency printedCurrency storeCurrency
  conversion(country: ${'$'}country) { currency rate rateDate }
  store { $STORE_FIELDS }
  suggestedStore { $STORE_FIELDS }
  imagePaths imagesDeletedAt unseen
  lineCounts { total unmatched suggested matched ignored }
"""

/** Kontrolní součet (`sumStatus`, `computedTotal`) jen v detailu — seznam účtenek ho nepotřebuje. */
internal val RECEIPT_DETAIL_FIELDS = """
  $RECEIPT_FIELDS
  sumStatus computedTotal loyaltyCardUsed
  lines { $RECEIPT_LINE_FIELDS }
"""

/**
 * Bez Apollo — appka je malá, jeden POST /graphql endpoint stačí (stejná konvence jako
 * frontend/src/app/services/graphql-service.ts).
 */
/**
 * Read timeout pro `osmStoresAtAddress`. Server postupně volá Nominatim a Overpass (každý
 * s vlastním timeoutem 5 s / 7 s, connect + read, a s frontou sdíleného throttlu), takže běžných
 * 10 s z AppContainer nestačí ani na dvě pomalejší, ale úspěšné odpovědi — uživatel by místo
 * nabídky nebo hlášky „OpenStreetMap je nedostupná" dostal obecnou chybu sítě. Nabídka se
 * načítá v pozadí pickeru, delší čekání nic neblokuje.
 */
internal const val OSM_AT_ADDRESS_READ_TIMEOUT_S = 30L

class GraphQlClient(
  private val authRepository: AuthRepository,
  private val client: OkHttpClient,
  /** Země z Nastavení — do její měny server přepočítá částky účtenek (`Receipt.conversion`). */
  private val country: () -> String,
) {

  private val json = Json { ignoreUnknownKeys = true }
  private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

  suspend fun productByCode(code: String): Product? {
    val query = "query(${'$'}code: String!) { productByCode(code: ${'$'}code) { $PRODUCT_FIELDS } }"
    val variables = buildJsonObject { put("code", code) }
    return execute(query, variables, GraphQlResponse.serializer(ProductByCodeData.serializer())).productByCode
  }

  /**
   * Session cache nad [productLookupByCode] — klíč je normalizovaný kód ([normalizeCode]), ať
   * appka na stejný kód (sken i formulář nového zboží se ptají nezávisle) nejde na server
   * dvakrát. `OFF_UNAVAILABLE` (přechodný výpadek/rate limit) appka necachuje, ať další pokus
   * zkusí server znovu; evikce po založení zboží ([invalidateLookup]), jinak by další sken
   * stejného kódu ukázal zastaralý `OFF_CANDIDATE` místo `EXISTING`. Backend má vlastní DB cache
   * (7 dní), tahle šetří jen requesty klienta. Zrcadlo webu (`product-service.ts`).
   */
  private val lookupCache = ConcurrentHashMap<String, ProductLookupResult>()

  suspend fun productLookupByCode(code: String): ProductLookupResult {
    val key = normalizeCode(code)
    lookupCache[key]?.let { return it }
    val query = "query(${'$'}code: String!) { productLookupByCode(code: ${'$'}code) { status product { $PRODUCT_FIELDS } candidate { code name nameLang names { lang name source editedByMe } brandName category { id name slug path } unitBase netContentValue netContentUom image { url thumbnailUrl kind lang attribution } images { url thumbnailUrl kind lang attribution } sourceUrl attribution } } }"
    val variables = buildJsonObject { put("code", code) }
    val result = execute(query, variables, GraphQlResponse.serializer(ProductLookupByCodeData.serializer())).productLookupByCode
    if (result.status != "OFF_UNAVAILABLE") lookupCache[key] = result
    return result
  }

  private fun invalidateLookup(code: String?) {
    if (code.isNullOrBlank()) return
    lookupCache.remove(normalizeCode(code))
  }

  /** Plný detail produktu (karta produktu) — na rozdíl od productByCode tahá i stats/quality/externalLinks. */
  suspend fun productById(id: String): Product? {
    val query = "query(${'$'}id: ID!) { product(id: ${'$'}id) { $PRODUCT_DETAIL_FIELDS } }"
    val variables = buildJsonObject { put("id", id) }
    return execute(query, variables, GraphQlResponse.serializer(ProductData.serializer())).product
  }

  /**
   * Obchody z vlastního katalogu v okolí. `radiusKm` NEMÁ výchozí hodnotu schválně — okruh si
   * uživatel volí v Nastavení (NearbyRadiusStore) a tichý default by tu volbu obešel.
   */
  suspend fun nearbyStores(lat: Double, lon: Double, radiusKm: Double): List<Store> {
    val query = """
      query(${'$'}lat: Float!, ${'$'}lon: Float!, ${'$'}radiusKm: Float) {
        nearbyStores(lat: ${'$'}lat, lon: ${'$'}lon, radiusKm: ${'$'}radiusKm) { $STORE_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("lat", lat)
      put("lon", lon)
      put("radiusKm", radiusKm)
    }
    return execute(query, variables, GraphQlResponse.serializer(NearbyStoresData.serializer())).nearbyStores
  }

  /**
   * Provozovny v okolí podle OpenStreetMap — nabídka k založení obchodu, který appka ve vlastním
   * katalogu nezná. Vyžaduje přihlášení (bez `createStore` je kandidát k ničemu), volá se proto
   * až když je vlastní nabídka prázdná, ne při každém skenu: Overpass je pomalý a jeho kvóta
   * je cizí.
   */
  suspend fun nearbyOsmStores(lat: Double, lon: Double, radiusKm: Double): OsmStoreCandidateResult {
    val query = """
      query(${'$'}lat: Float!, ${'$'}lon: Float!, ${'$'}radiusKm: Float) {
        nearbyOsmStores(lat: ${'$'}lat, lon: ${'$'}lon, radiusKm: ${'$'}radiusKm) {
          status attribution
          candidates { name street city postalCode country lat lon osmRef distanceMeters brand }
        }
      }
    """
    val variables = buildJsonObject {
      put("lat", lat)
      put("lon", lon)
      put("radiusKm", radiusKm)
    }
    return execute(query, variables, GraphQlResponse.serializer(NearbyOsmStoresData.serializer())).nearbyOsmStores
  }

  /**
   * Provozovny podle OpenStreetMap kolem ADRESY obchodu z hlavičky účtenky — účtenka se
   * zpracovává doma, takže poloha telefonu ([nearbyOsmStores]) nic neříká. Server adresu
   * geokóduje a vrací stejný typ; kandidáty s názvem podobným [name] řadí nahoru a obchody, které
   * katalog už zná, vyřazuje. `distanceMeters` je proto vzdálenost od ADRESY, ne od uživatele.
   * [country] je země zvolená v appce (CountryStore) — rozhoduje klient, ne země uložená v účtu
   * (kořenový CLAUDE.md, „Volba jazyka je na klientovi"). Okruh se neposílá: explicitní `null` by
   * v GraphQL přebil výchozí hodnotu ze schématu. Vyžaduje přihlášení jako [nearbyOsmStores].
   */
  suspend fun osmStoresAtAddress(
    name: String?,
    street: String?,
    city: String,
    postalCode: String?,
    country: String?,
    searchOtherCountries: Boolean,
  ): OsmStoreCandidateResult {
    val query = """
      query(${'$'}name: String, ${'$'}street: String, ${'$'}city: String!, ${'$'}postalCode: String, ${'$'}country: String, ${'$'}searchOtherCountries: Boolean) {
        osmStoresAtAddress(name: ${'$'}name, street: ${'$'}street, city: ${'$'}city, postalCode: ${'$'}postalCode, country: ${'$'}country, searchOtherCountries: ${'$'}searchOtherCountries) {
          status attribution
          candidates { name street city postalCode country lat lon osmRef distanceMeters brand }
        }
      }
    """
    val variables = buildJsonObject {
      put("name", name)
      put("street", street)
      put("city", city)
      put("postalCode", postalCode)
      put("country", country)
      put("searchOtherCountries", searchOtherCountries)
    }
    return execute(
      query, variables, GraphQlResponse.serializer(OsmStoresAtAddressData.serializer()),
      readTimeoutSeconds = OSM_AT_ADDRESS_READ_TIMEOUT_S,
    ).osmStoresAtAddress
  }

  /**
   * Hledání s volitelným filtrem obchod/město/země a řazením — mobilní protějšek k
   * frontend product-service.ts. storeId/city/country null = appka nechá server dosadit
   * (viewerova země, jinak app.i18n.default-country) — country ale posíláme explicitně z
   * CountryStore (docs/lokalizace.md, "Country selector v UI"), appka je autoritativní.
   */
  suspend fun searchProducts(
    query: String,
    storeId: String? = null,
    city: String? = null,
    categoryId: String? = null,
    country: String? = null,
    sort: String = "REPORT_COUNT",
    first: Int = 20,
    offset: Int = 0,
  ): ProductSearchResult {
    val gql = """
      query(${'$'}query: String!, ${'$'}storeId: ID, ${'$'}city: String, ${'$'}categoryId: ID, ${'$'}country: String, ${'$'}sort: ProductSort, ${'$'}first: Int, ${'$'}offset: Int) {
        searchProducts(query: ${'$'}query, storeId: ${'$'}storeId, city: ${'$'}city, categoryId: ${'$'}categoryId, country: ${'$'}country, sort: ${'$'}sort, first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items { $SEARCH_ITEM_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("query", query)
      put("storeId", storeId)
      put("city", city)
      put("categoryId", categoryId)
      put("country", country)
      put("sort", sort)
      put("first", first)
      put("offset", offset)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SearchProductsData.serializer())).searchProducts
  }

  /** Číselník obchodů/měst pro filtr hledání (jen ty, kde je skutečně nějaká cena). country viz searchProducts. */
  suspend fun searchFacets(country: String? = null): SearchFacets {
    val gql = """
      query(${'$'}country: String) {
        searchFacets(country: ${'$'}country) { cities stores { $STORE_FIELDS } }
      }
    """
    val variables = buildJsonObject { put("country", country) }
    return execute(gql, variables, GraphQlResponse.serializer(SearchFacetsData.serializer())).searchFacets
  }

  /** Číselník zemí, které appka zná (app.i18n.country-currency/country-locale) — mobilní protějšek country-service.ts. */
  suspend fun countries(): List<CountryInfo> {
    val gql = "{ countries { code currency defaultLocale } }"
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(CountriesData.serializer())).countries
  }

  /**
   * Uloží preferovaný jazyk (a volitelně zemi) na server — VÝHRADNĚ pro asynchronní výstup
   * (OTP e-mail), appka z něj nikdy nerozhoduje o obsahu odpovědi (docs/lokalizace.md). Stejný
   * vzor jako web viewer-service.ts. Vyžaduje přihlášení.
   */
  suspend fun setLocale(locale: String, country: String? = null): SetLocaleResult {
    val gql = """
      mutation(${'$'}locale: String!, ${'$'}country: String) {
        setLocale(locale: ${'$'}locale, country: ${'$'}country) { locale country }
      }
    """
    val variables = buildJsonObject {
      put("locale", locale)
      put("country", country)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SetLocaleData.serializer())).setLocale
  }

  /** Výchozí země účtu, který žádnou nemá. Vrací skutečnou — mohlo ji mezitím zapsat jiné zařízení. */
  suspend fun initializeCountry(locale: String, initialCountry: String): SetLocaleResult {
    val gql = """
      mutation(${'$'}locale: String!, ${'$'}initialCountry: String!) {
        setLocale(locale: ${'$'}locale, initialCountry: ${'$'}initialCountry) { locale country }
      }
    """
    val variables = buildJsonObject {
      put("locale", locale)
      put("initialCountry", initialCountry)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SetLocaleData.serializer())).setLocale
  }

  /** Denní řada z agg.price_daily pro graf vývoje ceny — viz priceHistory v schema.graphqls. */
  suspend fun priceHistory(
    productId: String,
    priceKind: String = "REGULAR",
    storeId: String? = null,
    days: Int = 90,
  ): PriceHistory {
    val gql = """
      query(${'$'}productId: ID!, ${'$'}priceKind: PriceKind, ${'$'}storeId: ID, ${'$'}days: Int) {
        priceHistory(productId: ${'$'}productId, priceKind: ${'$'}priceKind, storeId: ${'$'}storeId, days: ${'$'}days) {
          priceKind days currency displayCurrency rateAttribution
          store { $STORE_FIELDS }
          points { day priceAmount unitPrice nObs storeCount convertedUnitPrice convertedPriceAmount }
        }
      }
    """
    val variables = buildJsonObject {
      put("productId", productId)
      put("priceKind", priceKind)
      put("storeId", storeId)
      put("days", days)
    }
    return execute(gql, variables, GraphQlResponse.serializer(PriceHistoryData.serializer())).priceHistory
  }

  /** Hvězdičky 1–5 (5 nejlepší) — vyžaduje přihlášení, jinak GraphQL UNAUTHORIZED. */
  suspend fun rateProduct(productId: String, stars: Int): ProductQuality {
    val gql = """
      mutation(${'$'}productId: ID!, ${'$'}stars: Int!) {
        rateProduct(productId: ${'$'}productId, stars: ${'$'}stars) { average count }
      }
    """
    val variables = buildJsonObject {
      put("productId", productId)
      put("stars", stars)
    }
    return execute(gql, variables, GraphQlResponse.serializer(RateProductData.serializer())).rateProduct
  }

  /**
   * Recenze pod zbožím — anonym dostane `loginRequired=true` a prázdné `items`, ale skutečný
   * `totalCount` (docs/reputace.md, T1: texty recenzí vidí jen přihlášený).
   */
  suspend fun productReviews(productId: String, first: Int = 20, offset: Int = 0): ProductReviewResult {
    val gql = """
      query(${'$'}productId: ID!, ${'$'}first: Int, ${'$'}offset: Int) {
        productReviews(productId: ${'$'}productId, first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore loginRequired
          items { $PRODUCT_REVIEW_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("productId", productId)
      put("first", first)
      put("offset", offset)
    }
    return execute(gql, variables, GraphQlResponse.serializer(ProductReviewsData.serializer())).productReviews
  }

  /** Text vyžaduje existující hvězdičkové hodnocení (REVIEW_REQUIRES_RATING) — zapsat je nejdřív rateProduct. */
  suspend fun saveProductReviewText(productId: String, text: String): MyProductReview {
    val gql = """
      mutation(${'$'}productId: ID!, ${'$'}text: String!) {
        saveProductReviewText(productId: ${'$'}productId, text: ${'$'}text) { stars text updatedAt }
      }
    """
    val variables = buildJsonObject {
      put("productId", productId)
      put("text", text)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SaveProductReviewTextData.serializer()))
      .saveProductReviewText
  }

  /** Smazání textu — hvězdičky zůstávají beze změny. */
  suspend fun deleteProductReviewText(productId: String): MyProductReview {
    val gql = """
      mutation(${'$'}productId: ID!) {
        deleteProductReviewText(productId: ${'$'}productId) { stars text updatedAt }
      }
    """
    val variables = buildJsonObject { put("productId", productId) }
    return execute(gql, variables, GraphQlResponse.serializer(DeleteProductReviewTextData.serializer()))
      .deleteProductReviewText
  }

  /**
   * Veřejná identita přihlášeného uživatele — null pro anonyma.
   *
   * `me` je jediný dotaz, kde odmítnutý token NENÍ k rozeznání od anonyma: server vrátí prostě
   * `null` bez `errors` (`ViewerGraphQlController.me`), takže obecná obnova v [executeAttempt]
   * se na něm nikdy nechytí. Když jsme se ptali S tokenem a přišlo `null`, token tedy server
   * neuznal — jednou zkusíme obnovu a dotaz zopakujeme. Když je `null` i podruhé, session je
   * opravdu pryč a [AuthRepository.recoverFromUnauthorized] ji už zrušila; appka tak spadne
   * na přihlašovací obrazovku místo aby dál tvrdila "Přihlášen" bez jména.
   */
  suspend fun me(): Viewer? {
    val gql = "{ me { $VIEWER_FIELDS } }"
    val token = authRepository.validAccessToken()
    val viewer = execute(gql, buildJsonObject {}, GraphQlResponse.serializer(MeData.serializer())).me
    if (viewer != null || token == null) return viewer
    if (!authRepository.recoverFromUnauthorized(token)) return null
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(MeData.serializer())).me
  }

  /**
   * Jméno, příjmení, přezdívka, telefon, kontaktní e-mail, viditelnost (docs/soukromi.md,
   * "Profil uživatele a viditelnost"). Avatar se nahrává přes REST (MediaClient.uploadAvatar),
   * tahle mutace ho jen umí smazat (viz deleteAvatar). Vyžaduje přihlášení.
   */
  suspend fun updateProfile(input: UpdateProfileInput): Viewer {
    val gql = """
      mutation(${'$'}input: UpdateProfileInput!) {
        updateProfile(input: ${'$'}input) { $VIEWER_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(UpdateProfileInput.serializer(), input))
    }
    return execute(gql, variables, GraphQlResponse.serializer(UpdateProfileData.serializer())).updateProfile
  }

  /** Smazání avatara profilu. Vyžaduje přihlášení. */
  suspend fun deleteAvatar(): Viewer {
    val gql = """
      mutation {
        deleteAvatar { $VIEWER_FIELDS }
      }
    """
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(DeleteAvatarData.serializer())).deleteAvatar
  }

  /** Zobrazovací měny a stav kurzovního lístku ČNB — pro atribuci v Nastavení (docs/lokalizace.md). */
  suspend fun fxInfo(): FxInfo {
    val gql = "{ fxInfo { displayCurrencies latestRateDate attribution } }"
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(FxInfoData.serializer())).fxInfo
  }

  suspend fun submitObservations(input: SubmitObservationsInput): List<PriceObservation> {
    val query = """
      mutation(${'$'}input: SubmitObservationsInput!) {
        submitObservations(input: ${'$'}input) {
          id priceAmount unitPrice priceKind quantityBasis promoValidFrom promoValidTo observedAt status
        }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(SubmitObservationsInput.serializer(), input))
    }
    return execute(query, variables, GraphQlResponse.serializer(SubmitObservationsData.serializer())).submitObservations
  }

  /**
   * Našeptávač obchodů podle názvu/města — doplněk k nearbyStores pro zápis ceny bez sdílení
   * polohy nebo zpětně z domova (docs/datovy-model.md, "Identita provozovny").
   */
  suspend fun searchStores(query: String? = null, city: String? = null, first: Int = 20): StoreSearchResult {
    val gql = """
      query(${'$'}query: String, ${'$'}city: String, ${'$'}first: Int) {
        searchStores(query: ${'$'}query, city: ${'$'}city, first: ${'$'}first) {
          totalCount hasMore
          items { $STORE_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("query", query)
      put("city", city)
      put("first", first)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SearchStoresData.serializer())).searchStores
  }

  /**
   * Číselník řetězců pro našeptávání při zakládání obchodu (docs/stav-implementace.md) —
   * fixní kurátorský číselník naplněný migrací, mobilní protějšek frontend store-service.ts.
   * Bez country server dosadí zemi vieweru.
   */
  suspend fun chains(query: String? = null, country: String? = null, first: Int = 20): List<RetailChain> {
    val gql = """
      query(${'$'}query: String, ${'$'}country: String, ${'$'}first: Int) {
        chains(query: ${'$'}query, country: ${'$'}country, first: ${'$'}first) { id name chainType country aliases }
      }
    """
    val variables = buildJsonObject {
      put("query", query)
      put("country", country)
      put("first", first)
    }
    return execute(gql, variables, GraphQlResponse.serializer(ChainsData.serializer())).chains
  }

  /**
   * Nabídka zboží pro zápis ceny — s názvem podobné položky (nabídne existující druhovou položku
   * před založením nového, docs/reputace.md), s PRÁZDNÝM názvem a vybraným obchodem celá lokální
   * nabídka té provozovny, aby uživatel viděl, co v obchodě je, dřív než začne vymýšlet název.
   */
  suspend fun productSuggestions(name: String, storeId: String? = null, first: Int = 10): List<ProductSummary> {
    val gql = """
      query(${'$'}name: String, ${'$'}storeId: ID, ${'$'}first: Int) {
        productSuggestions(name: ${'$'}name, storeId: ${'$'}storeId, first: ${'$'}first) { $PRODUCT_SUMMARY_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("name", name)
      put("storeId", storeId)
      put("first", first)
    }
    return execute(gql, variables, GraphQlResponse.serializer(ProductSuggestionsData.serializer())).productSuggestions
  }

  /**
   * Plochý seznam kategorií pro formulář nového zboží — sortOrder navíc oproti Product.category
   * fragmentům výš (řádky 52/79), klient si z něj staví strom (ui/common/CategoryTree.kt).
   */
  suspend fun categories(): List<Category> {
    val gql = "{ categories { id name slug path sortOrder } }"
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(CategoriesData.serializer())).categories
  }

  /**
   * Geokódování adresy přes server (nikdy přímo z appky, viz docs/soukromi.md). Chyba/výpadek
   * na backendu se vždy projeví jako `status = UNAVAILABLE` a prázdný seznam, ne jako výjimka.
   * [searchOtherCountries] jen u předpokládané země — Nominatim adresu z jiné země nenajde.
   */
  suspend fun geocodeAddress(
    street: String?,
    city: String,
    postalCode: String?,
    country: String,
    searchOtherCountries: Boolean,
  ): GeocodeResult {
    val gql = """
      query(${'$'}street: String, ${'$'}city: String!, ${'$'}postalCode: String, ${'$'}country: String, ${'$'}searchOtherCountries: Boolean) {
        geocodeAddress(street: ${'$'}street, city: ${'$'}city, postalCode: ${'$'}postalCode, country: ${'$'}country, searchOtherCountries: ${'$'}searchOtherCountries) {
          status attribution
          candidates { lat lon displayName osmRef country }
          areas { lat lon displayName osmRef country }
        }
      }
    """
    val variables = buildJsonObject {
      put("street", street)
      put("city", city)
      put("postalCode", postalCode)
      put("country", country)
      put("searchOtherCountries", searchOtherCountries)
    }
    // Server se Nominatimu může zeptat třikrát za sebou (u neznámého domu i na obec), do
    // výchozích 10 s se to nevejde.
    return execute(
      gql, variables, GraphQlResponse.serializer(GeocodeAddressData.serializer()),
      readTimeoutSeconds = OSM_AT_ADDRESS_READ_TIMEOUT_S,
    ).geocodeAddress
  }

  /** Předvyplnění formuláře obchodu z veřejného rejstříku ARES — null, když IČO neexistuje nebo je ARES nedostupný. */
  suspend fun companyByIco(ico: String): CompanyInfo? {
    val gql = """
      query(${'$'}ico: String!) {
        companyByIco(ico: ${'$'}ico) { ico name street city postalCode }
      }
    """
    val variables = buildJsonObject { put("ico", ico) }
    return execute(gql, variables, GraphQlResponse.serializer(CompanyByIcoData.serializer())).companyByIco
  }

  /** Detail provozovny (adresa, mapa, fotky) — pro obrazovku obchodu, viz productById na produktu. */
  suspend fun storeById(id: String): Store? {
    val query = "query(${'$'}id: ID!) { store(id: ${'$'}id) { $STORE_DETAIL_FIELDS } }"
    val variables = buildJsonObject { put("id", id) }
    return execute(query, variables, GraphQlResponse.serializer(StoreData.serializer())).store
  }

  /**
   * Opačný směr než geocodeAddress — souřadnice na adresu, pro tlačítko "Použít mou polohu"
   * při editaci obchodu. Výpadek na backendu se projeví jako prázdná pole, ne jako výjimka.
   */
  suspend fun reverseGeocode(lat: Double, lon: Double): ReverseGeocodeResult {
    val query = """
      query(${'$'}lat: Float!, ${'$'}lon: Float!) {
        reverseGeocode(lat: ${'$'}lat, lon: ${'$'}lon) {
          status street city postalCode country osmRef attribution
        }
      }
    """
    val variables = buildJsonObject {
      put("lat", lat)
      put("lon", lon)
    }
    return execute(query, variables, GraphQlResponse.serializer(ReverseGeocodeData.serializer())).reverseGeocode
  }

  /** Popisek a pořadí (nejnižší sortOrder = hlavní fotka záznamu). Jen autor fotky. */
  suspend fun updatePhoto(id: String, caption: String?, sortOrder: Int?, lang: String? = null): Photo {
    val query = """
      mutation(${'$'}id: ID!, ${'$'}caption: String, ${'$'}sortOrder: Int, ${'$'}lang: String) {
        updatePhoto(id: ${'$'}id, caption: ${'$'}caption, sortOrder: ${'$'}sortOrder, lang: ${'$'}lang) { $PHOTO_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("id", id)
      put("caption", caption)
      put("sortOrder", sortOrder)
      put("lang", lang)
    }
    return execute(query, variables, GraphQlResponse.serializer(UpdatePhotoData.serializer())).updatePhoto
  }

  /** Smazání vlastní fotky. Jen autor. */
  suspend fun deletePhoto(id: String): Boolean {
    val query = "mutation(${'$'}id: ID!) { deletePhoto(id: ${'$'}id) }"
    val variables = buildJsonObject { put("id", id) }
    return execute(query, variables, GraphQlResponse.serializer(DeletePhotoData.serializer())).deletePhoto
  }

  /** Založení provozovny — vyžaduje přihlášení (docs/reputace.md, T1). */
  suspend fun createStore(input: CreateStoreInput): Store {
    val gql = """
      mutation(${'$'}input: CreateStoreInput!) {
        createStore(input: ${'$'}input) { $STORE_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(CreateStoreInput.serializer(), input))
    }
    return execute(gql, variables, GraphQlResponse.serializer(CreateStoreData.serializer())).createStore
  }

  /** Založení zboží — s naskenovaným EANem i bez něj (bezkódová druhová položka). Vyžaduje přihlášení. */
  suspend fun createProduct(input: CreateProductInput): Product {
    val gql = """
      mutation(${'$'}input: CreateProductInput!) {
        createProduct(input: ${'$'}input) { $PRODUCT_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(CreateProductInput.serializer(), input))
    }
    val product = execute(gql, variables, GraphQlResponse.serializer(CreateProductData.serializer())).createProduct
    invalidateLookup(input.code)
    return product
  }

  /**
   * Založení identity zboží nad potvrzeným OFF kandidátem (`productLookupByCode`, status
   * `OFF_CANDIDATE`) — na rozdíl od [createProduct] OFF hodnoty nekopíruje do `core.product`,
   * jen je potvrzuje/patchuje (`OffProductCatalogService` na backendu). Vyžaduje přihlášení.
   */
  suspend fun createProductFromOff(input: CreateProductFromOffInput): Product {
    val gql = """
      mutation(${'$'}input: CreateProductFromOffInput!) {
        createProductFromOff(input: ${'$'}input) { $PRODUCT_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(CreateProductFromOffInput.serializer(), input))
    }
    val product = execute(
      gql, variables, GraphQlResponse.serializer(CreateProductFromOffData.serializer()),
    ).createProductFromOff
    invalidateLookup(input.code)
    return product
  }

  /**
   * Úprava existujícího zboží jako patch nad core.product_user_edit — globální řádek se
   * nemění, úpravu vidí jen autor (docs/datovy-model.md, "Uživatelská vrstva nad globálními
   * daty"). Vyžaduje přihlášení.
   */
  suspend fun updateProduct(id: String, input: UpdateProductInput): Product {
    val gql = """
      mutation(${'$'}id: ID!, ${'$'}input: UpdateProductInput!) {
        updateProduct(id: ${'$'}id, input: ${'$'}input) { $PRODUCT_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("id", id)
      put("input", json.encodeToJsonElement(UpdateProductInput.serializer(), input))
    }
    return execute(gql, variables, GraphQlResponse.serializer(UpdateProductData.serializer())).updateProduct
  }

  /** Úprava existující provozovny jako patch nad core.store_user_edit — vyžaduje přihlášení. */
  suspend fun updateStore(id: String, input: UpdateStoreInput): Store {
    val gql = """
      mutation(${'$'}id: ID!, ${'$'}input: UpdateStoreInput!) {
        updateStore(id: ${'$'}id, input: ${'$'}input) { $STORE_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("id", id)
      put("input", json.encodeToJsonElement(UpdateStoreInput.serializer(), input))
    }
    return execute(gql, variables, GraphQlResponse.serializer(UpdateStoreData.serializer())).updateStore
  }

  /**
   * Nahlášení zboží/obchodu jako podezřelého nebo nesmyslného — hlasuje se o faktu, nikdy o
   * člověku (docs/reputace.md, "Nesouhlas se vyjadřuje k faktu, ne k člověku"). Vyžaduje
   * přihlášení; opakované nahlášení stejným člověkem nic nemění.
   */
  suspend fun flagRecord(recordType: String, recordId: String, reason: String? = null): FlagResult {
    val gql = """
      mutation(${'$'}recordType: RecordType!, ${'$'}recordId: ID!, ${'$'}reason: String) {
        flagRecord(recordType: ${'$'}recordType, recordId: ${'$'}recordId, reason: ${'$'}reason) { flagCount hidden }
      }
    """
    val variables = buildJsonObject {
      put("recordType", recordType)
      put("recordId", recordId)
      put("reason", reason)
    }
    return execute(gql, variables, GraphQlResponse.serializer(FlagRecordData.serializer())).flagRecord
  }

  /**
   * Veřejná konfigurace zpětné vazby (limity, GitHub Issues, prahy nenápadné výzvy) — funguje
   * i bez přihlášení.
   */
  suspend fun feedbackSettings(): FeedbackSettings {
    val gql = """
      query {
        feedbackSettings {
          githubIssuesUrl minSubjectLength maxSubjectLength maxBodyLength maxRatingCommentLength
          promptAfterUses promptAfterDays promptSnoozeDays promptMaxDismissals
        }
      }
    """
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(FeedbackSettingsData.serializer()))
      .feedbackSettings
  }

  /**
   * Nepřečtené odpovědi správce napříč vlastními vlákny (odznak u Nastavení). Anonym dostane 0 —
   * i ten s prošlým access tokenem, proto token jde jako všude přes `validAccessToken`.
   */
  suspend fun feedbackUnreadCount(): Int {
    val gql = "query { feedbackUnreadCount }"
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(FeedbackUnreadCountData.serializer()))
      .feedbackUnreadCount
  }

  /** Vlastní vlákna zpětné vazby od poslední aktivity (docs/soukromi.md, „Zpětná vazba"). Vyžaduje přihlášení. */
  suspend fun myFeedbackThreads(first: Int = 20, offset: Int = 0): FeedbackThreadPage {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myFeedbackThreads(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore unreadCount canWrite
          items { id type subject status createdAt lastActivityAt unreadCount }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyFeedbackThreadsData.serializer())).myFeedbackThreads
  }

  /** Detail vlastního vlákna — otevření na serveru označí odpovědi správce za přečtené. Vyžaduje přihlášení. */
  suspend fun myFeedbackThread(id: String): FeedbackThreadDetail {
    val gql = """
      query(${'$'}id: ID!) {
        myFeedbackThread(id: ${'$'}id) { $FEEDBACK_THREAD_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject { put("id", id) }
    return execute(gql, variables, GraphQlResponse.serializer(MyFeedbackThreadData.serializer())).myFeedbackThread
  }

  /**
   * Nové vlákno zpětné vazby. Platformu (Android) doplní server z hlavičky X-Client-Kind
   * (`ClientKindInterceptor`), technické údaje jdou jen se souhlasem ([CreateFeedbackThreadInput.techInfo]).
   */
  suspend fun createFeedbackThread(input: CreateFeedbackThreadInput): FeedbackThreadDetail {
    val gql = """
      mutation(${'$'}input: CreateFeedbackThreadInput!) {
        createFeedbackThread(input: ${'$'}input) { $FEEDBACK_THREAD_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("input", json.encodeToJsonElement(CreateFeedbackThreadInput.serializer(), input))
    }
    return execute(gql, variables, GraphQlResponse.serializer(CreateFeedbackThreadData.serializer()))
      .createFeedbackThread
  }

  /** Odpověď ve vlastním vlákně; do uzavřeného psát nejde (FEEDBACK_THREAD_CLOSED). */
  suspend fun replyFeedbackThread(id: String, body: String): FeedbackThreadDetail {
    val gql = """
      mutation(${'$'}id: ID!, ${'$'}body: String!) {
        replyFeedbackThread(id: ${'$'}id, body: ${'$'}body) { $FEEDBACK_THREAD_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject { put("id", id); put("body", body) }
    return execute(gql, variables, GraphQlResponse.serializer(ReplyFeedbackThreadData.serializer()))
      .replyFeedbackThread
  }

  /** Skutečné smazání vlastního vlákna i se zprávami (ne skrytí). */
  suspend fun deleteFeedbackThread(id: String): Boolean {
    val gql = """
      mutation(${'$'}id: ID!) {
        deleteFeedbackThread(id: ${'$'}id)
      }
    """
    val variables = buildJsonObject { put("id", id) }
    return execute(gql, variables, GraphQlResponse.serializer(DeleteFeedbackThreadData.serializer()))
      .deleteFeedbackThread
  }

  /**
   * 👍/👎 z nenápadné výzvy (`ui/feedback/FeedbackPromptCard.kt`), volitelně s krátkým
   * komentářem — server ho ukládá bez vazby na uživatele, funguje i bez přihlášení.
   */
  suspend fun submitFeedbackRating(value: String, comment: String?, appVersion: String?): Boolean {
    val gql = """
      mutation(${'$'}value: FeedbackRatingValue!, ${'$'}comment: String, ${'$'}appVersion: String) {
        submitFeedbackRating(value: ${'$'}value, comment: ${'$'}comment, appVersion: ${'$'}appVersion)
      }
    """
    val variables = buildJsonObject {
      put("value", value)
      put("comment", comment)
      put("appVersion", appVersion)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SubmitFeedbackRatingData.serializer()))
      .submitFeedbackRating
  }

  /**
   * "Moje příspěvky" — vlastní založené zboží, nejnovější první, se stavem zveřejnění
   * (docs/datovy-model.md, "Uživatelská vrstva nad globálními daty"). Vyžaduje přihlášení.
   */
  suspend fun myProducts(first: Int = 20, offset: Int = 0): MyProductResult {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myProducts(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items {
            createdAt
            publication { $PUBLICATION_STATUS_FIELDS }
            product { $PRODUCT_SUMMARY_FIELDS }
          }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyProductsData.serializer())).myProducts
  }

  /** Vlastní založené provozovny, stejný princip jako [myProducts]. Vyžaduje přihlášení. */
  suspend fun myStores(first: Int = 20, offset: Int = 0): MyStoreResult {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myStores(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items {
            createdAt
            publication { $PUBLICATION_STATUS_FIELDS }
            store { $STORE_FIELDS }
          }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyStoresData.serializer())).myStores
  }

  /**
   * Vlastní zapsané ceny, nejnovější první — stav zveřejnění se dědí od blokujícího
   * katalogového záznamu (zboží/obchod), samotná cena žádný práh nemá. Vyžaduje přihlášení.
   */
  suspend fun myObservations(first: Int = 20, offset: Int = 0): MyObservationResult {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myObservations(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items {
            priceKind priceAmount unitPrice currency promoValidFrom promoValidTo observedAt createdAt
            converted { $CONVERTED_PRICE_FIELDS }
            publication { $PUBLICATION_STATUS_FIELDS }
            product { $PRODUCT_SUMMARY_FIELDS }
            store { $STORE_FIELDS }
          }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyObservationsData.serializer())).myObservations
  }

  /** Vlastní úpravy CIZÍCH záznamů (core.product_user_edit/core.store_user_edit) — vždy PENDING_MERGE. */
  suspend fun myEdits(first: Int = 20, offset: Int = 0): MyEditResult {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myEdits(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items {
            recordType updatedAt changedFields
            publication { $PUBLICATION_STATUS_FIELDS }
            product { $PRODUCT_SUMMARY_FIELDS }
            store { $STORE_FIELDS }
          }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyEditsData.serializer())).myEdits
  }

  /** Vlastní recenze s textem — na rozdíl od productReviews i skryté moderací (autor vidí proč). */
  suspend fun myReviews(first: Int = 20, offset: Int = 0): MyReviewResult {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int) {
        myReviews(first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items {
            stars text createdAt updatedAt hidden
            product { $PRODUCT_SUMMARY_FIELDS }
          }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset) }
    return execute(gql, variables, GraphQlResponse.serializer(MyReviewsData.serializer())).myReviews
  }

  // --- Účtenky (docs/soukromi.md, „Účtenky") — vidí je jen vlastník, všechno vyžaduje přihlášení.

  /**
   * [filter] je hodnota `enum ReceiptListFilter` ze schématu (ALL/TO_REVIEW/PROCESSING/DONE/FAILED);
   * `totalCount` pak platí pro zvolenou skupinu, `filterCounts` nese počty všech.
   */
  suspend fun myReceipts(first: Int = 20, offset: Int = 0, filter: String = "ALL"): ReceiptPage {
    val gql = """
      query(${'$'}first: Int, ${'$'}offset: Int, ${'$'}filter: ReceiptListFilter, ${'$'}country: String) {
        myReceipts(first: ${'$'}first, offset: ${'$'}offset, filter: ${'$'}filter) {
          totalCount hasMore
          filterCounts { all toReview processing done failed }
          items { $RECEIPT_FIELDS }
        }
      }
    """
    val variables = buildJsonObject { put("first", first); put("offset", offset); put("filter", filter); put("country", country()) }
    return execute(gql, variables, GraphQlResponse.serializer(MyReceiptsData.serializer())).myReceipts
  }

  suspend fun receipt(id: String): Receipt? {
    val gql = "query(${'$'}id: ID!, ${'$'}country: String) { receipt(id: ${'$'}id) { $RECEIPT_DETAIL_FIELDS } }"
    val variables = buildJsonObject { put("id", id); put("country", country()) }
    return execute(gql, variables, GraphQlResponse.serializer(ReceiptData.serializer())).receipt
  }

  /** Počet účtenek s novinkou (odznak, notifikace) a aktuální verze textu souhlasu. */
  suspend fun receiptSummary(): ReceiptSummary {
    val gql = "query { receiptSummary { unseenCount consentVersion } }"
    return execute(gql, buildJsonObject {}, GraphQlResponse.serializer(ReceiptSummaryData.serializer())).receiptSummary
  }

  /** Našeptávač zboží k řádku — bez [query] hledá server podle textu z účtenky. */
  suspend fun receiptLineSuggestions(lineId: String, query: String? = null, first: Int = 10): List<ProductSummary> {
    val gql = """
      query(${'$'}lineId: ID!, ${'$'}query: String, ${'$'}first: Int) {
        receiptLineSuggestions(lineId: ${'$'}lineId, query: ${'$'}query, first: ${'$'}first) { $PRODUCT_SUMMARY_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("lineId", lineId)
      if (!query.isNullOrBlank()) put("query", query)
      put("first", first)
    }
    return execute(gql, variables, GraphQlResponse.serializer(ReceiptLineSuggestionsData.serializer()))
      .receiptLineSuggestions
  }

  /** Předvyplnění formuláře nového zboží z řádku účtenky (kategorie, gramáž, název, kód). */
  suspend fun receiptLineProductDefaults(lineId: String): ReceiptLineProductDefaults? {
    val gql = """
      query(${'$'}lineId: ID!) {
        receiptLineProductDefaults(lineId: ${'$'}lineId) {
          name code category { id name slug path } categorySource
          netContentValue netContentUom isVariableWeight netContentSource
        }
      }
    """
    return execute(gql, buildJsonObject { put("lineId", lineId) },
      GraphQlResponse.serializer(ReceiptLineProductDefaultsData.serializer())).receiptLineProductDefaults
  }

  /** Potvrzení/změna obchodu a data nákupu; null pole server nemění. [purchasedAt] je ISO-8601 s offsetem. */
  suspend fun updateReceiptHeader(id: String, storeId: String? = null, purchasedAt: String? = null): Receipt {
    val gql = """
      mutation(${'$'}id: ID!, ${'$'}storeId: ID, ${'$'}purchasedAt: DateTime, ${'$'}country: String) {
        updateReceiptHeader(id: ${'$'}id, storeId: ${'$'}storeId, purchasedAt: ${'$'}purchasedAt) { $RECEIPT_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("id", id)
      storeId?.let { put("storeId", it) }
      purchasedAt?.let { put("purchasedAt", it) }
      put("country", country())
    }
    return execute(gql, variables, GraphQlResponse.serializer(UpdateReceiptHeaderData.serializer())).updateReceiptHeader
  }

  /** Nakoupeno s kartou obchodu ano/ne/nevyplněno — druh ceny po slevě u nepotvrzených řádků. */
  suspend fun setReceiptLoyaltyCard(id: String, used: Boolean?): Receipt {
    val gql = """
      mutation(${'$'}id: ID!, ${'$'}used: Boolean, ${'$'}country: String) {
        setReceiptLoyaltyCard(id: ${'$'}id, used: ${'$'}used) { $RECEIPT_DETAIL_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("country", country())
      put("id", id)
      put("used", used)
    }
    return execute(gql, variables, GraphQlResponse.serializer(SetReceiptLoyaltyCardData.serializer())).setReceiptLoyaltyCard
  }

  suspend fun matchReceiptLine(lineId: String, productId: String, newProduct: Boolean = false): ReceiptLine {
    val gql = """
      mutation(${'$'}lineId: ID!, ${'$'}productId: ID!, ${'$'}newProduct: Boolean) {
        matchReceiptLine(lineId: ${'$'}lineId, productId: ${'$'}productId, newProduct: ${'$'}newProduct) { $RECEIPT_LINE_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("lineId", lineId)
      put("productId", productId)
      put("newProduct", newProduct)
    }
    return execute(gql, variables, GraphQlResponse.serializer(MatchReceiptLineData.serializer())).matchReceiptLine
  }

  suspend fun ignoreReceiptLine(lineId: String): ReceiptLine {
    val gql = "mutation(${'$'}lineId: ID!) { ignoreReceiptLine(lineId: ${'$'}lineId) { $RECEIPT_LINE_FIELDS } }"
    val variables = buildJsonObject { put("lineId", lineId) }
    return execute(gql, variables, GraphQlResponse.serializer(IgnoreReceiptLineData.serializer())).ignoreReceiptLine
  }

  suspend fun unmatchReceiptLine(lineId: String): ReceiptLine {
    val gql = "mutation(${'$'}lineId: ID!) { unmatchReceiptLine(lineId: ${'$'}lineId) { $RECEIPT_LINE_FIELDS } }"
    val variables = buildJsonObject { put("lineId", lineId) }
    return execute(gql, variables, GraphQlResponse.serializer(UnmatchReceiptLineData.serializer())).unmatchReceiptLine
  }

  /**
   * Zapíše ceny z vybraných řádků; kolize jednoho řádku ostatní neshodí (vrátí se ve `skipped`).
   * S [publishUnmatched] server zveřejní i nespárované řádky — cenu zapíše na „zboží z účtenky"
   * (`matchSource = RECEIPT_ITEM`), nezboží přeskočí s `RECEIPT_LINE_NOT_PRODUCT`.
   */
  suspend fun confirmReceiptLines(
    receiptId: String,
    lineIds: List<String>,
    publishUnmatched: Boolean = false,
  ): ConfirmReceiptLinesResult {
    val gql = """
      mutation(${'$'}receiptId: ID!, ${'$'}lineIds: [ID!]!, ${'$'}publishUnmatched: Boolean, ${'$'}country: String) {
        confirmReceiptLines(receiptId: ${'$'}receiptId, lineIds: ${'$'}lineIds, publishUnmatched: ${'$'}publishUnmatched) {
          confirmed
          skipped { $RECEIPT_LINE_FIELDS }
          receipt { $RECEIPT_DETAIL_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("receiptId", receiptId)
      put("lineIds", json.encodeToJsonElement(lineIds))
      put("publishUnmatched", publishUnmatched)
      put("country", country())
    }
    return execute(gql, variables, GraphQlResponse.serializer(ConfirmReceiptLinesData.serializer())).confirmReceiptLines
  }

  /**
   * Dopárování zboží z účtenky na skutečné zboží (docs/reputace.md, „Zboží z účtenky") — vlastní
   * ceny se přesunou hned, cizí až po `votesRequired` souhlasných hlasech. Vyžaduje přihlášení.
   */
  suspend fun rematchReceiptItem(productId: String, targetId: String): RematchReceiptItemResult {
    val gql = """
      mutation(${'$'}productId: ID!, ${'$'}targetId: ID!) {
        rematchReceiptItem(productId: ${'$'}productId, targetId: ${'$'}targetId) {
          merged votes votesRequired
          product { $PRODUCT_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("productId", productId)
      put("targetId", targetId)
    }
    val result = execute(gql, variables, GraphQlResponse.serializer(RematchReceiptItemData.serializer())).rematchReceiptItem
    // Sloučení přesune EAN zboží z účtenky na cíl (ProductMergeService.mergeCodes) — sken toho
    // kódu by jinak z [lookupCache] vrátil sloučený zbytek. Které kódy to byly, klient neví, proto celá.
    if (result.merged) lookupCache.clear()
    return result
  }

  suspend fun markReceiptSeen(id: String): Receipt {
    val gql = "mutation(${'$'}id: ID!, ${'$'}country: String) { markReceiptSeen(id: ${'$'}id) { $RECEIPT_FIELDS } }"
    val variables = buildJsonObject { put("id", id); put("country", country()) }
    return execute(gql, variables, GraphQlResponse.serializer(MarkReceiptSeenData.serializer())).markReceiptSeen
  }

  suspend fun deleteReceipt(id: String): Boolean {
    val gql = "mutation(${'$'}id: ID!) { deleteReceipt(id: ${'$'}id) }"
    val variables = buildJsonObject { put("id", id) }
    return execute(gql, variables, GraphQlResponse.serializer(DeleteReceiptData.serializer())).deleteReceipt
  }

  // --- Upozornění ke zboží (docs/upozorneni.md) — veřejné čtení, přihlášení nepotřebuje.

  /**
   * Aktivní upozornění, nejnovější první. [kind] (NoticeKind) a [sentiment] (NoticeSentiment)
   * jsou volitelný filtr; `null` jde na server jako explicitní null = bez filtru (argumenty
   * nemají ve schématu výchozí hodnotu, kterou by null přebil). [countries] (kód země zdroje,
   * `EU` = celoevropský) a [categories] (slug kořenové kategorie, `OTHER` = bez kategorie) jsou
   * nastavení uživatele z telefonu (ui/settings/NoticeFilterStore.kt); prázdný seznam = bez filtru.
   */
  suspend fun productNotices(
    kind: String?,
    sentiment: String?,
    countries: List<String> = emptyList(),
    categories: List<String> = emptyList(),
    first: Int = 20,
    offset: Int = 0,
  ): ProductNoticeResult {
    val gql = """
      query(${'$'}kind: NoticeKind, ${'$'}sentiment: NoticeSentiment, ${'$'}countries: [String!],
          ${'$'}categories: [String!], ${'$'}first: Int, ${'$'}offset: Int) {
        productNotices(kind: ${'$'}kind, sentiment: ${'$'}sentiment, countries: ${'$'}countries,
            categories: ${'$'}categories, first: ${'$'}first, offset: ${'$'}offset) {
          totalCount hasMore
          items { $NOTICE_FIELDS }
        }
      }
    """
    val variables = buildJsonObject {
      put("kind", kind)
      put("sentiment", sentiment)
      put("countries", json.encodeToJsonElement(countries))
      put("categories", json.encodeToJsonElement(categories))
      put("first", first)
      put("offset", offset)
    }
    return execute(gql, variables, GraphQlResponse.serializer(ProductNoticesData.serializer())).productNotices
  }

  /**
   * Upozornění ke zboží přihlášeného uživatele (docs/soukromi.md, „Upozornění na vlastní
   * zboží") — server je spočítá na vyžádání a nikam neukládá. [since] (ISO okamžik) = jen
   * zveřejněná od té doby, null = všechna aktivní; [categories] jako u [productNotices], země se
   * záměrně nefiltruje (nález z jiné země se týká stejného EAN). Anonym — i ten s prošlým
   * access tokenem, který server tiše odbaví jako anonyma — dostane prázdný seznam, takže
   * volající si platný token musí ověřit předem (`AuthRepository.validAccessToken`).
   */
  suspend fun myNoticeMatches(since: String?, categories: List<String> = emptyList()): List<OwnNoticeMatch> {
    val gql = """
      query(${'$'}since: DateTime, ${'$'}categories: [String!]) {
        myNoticeMatches(since: ${'$'}since, categories: ${'$'}categories) { $OWN_NOTICE_MATCH_FIELDS }
      }
    """
    val variables = buildJsonObject {
      put("since", since)
      put("categories", json.encodeToJsonElement(categories))
    }
    return execute(gql, variables, GraphQlResponse.serializer(MyNoticeMatchesData.serializer())).myNoticeMatches
  }

  private suspend fun <T> execute(
    query: String,
    variables: JsonObject,
    responseSerializer: KSerializer<GraphQlResponse<T>>,
    readTimeoutSeconds: Long? = null,
  ): T = withContext(Dispatchers.IO) {
    try {
      executeAttempt(query, variables, responseSerializer, allowRecovery = true, readTimeoutSeconds)
    } catch (e: Exception) {
      // Jediné hrdlo pro všechny GraphQL dotazy — appka do teď chybu jen zabalila do UiText
      // a zahodila (ui/common/ErrorMessages.kt), takže v logcatu po ní nezůstala žádná stopa.
      // Text dotazu (bez proměnných, ty mohou nést e-mail/OTP) jen v debug buildu — pomůže
      // odlišit syntax chybu GraphQL od výpadku sítě, aniž by v produkci přibyl citlivý údaj.
      val queryForLog = if (BuildConfig.DEBUG) "\n$query" else ""
      AppLog.e("GraphQL dotaz selhal: ${e::class.simpleName}: ${e.message}$queryForLog", e)
      throw e
    }
  }

  /**
   * [allowRecovery] = false na opakovaném pokusu po [AuthRepository.recoverFromUnauthorized] —
   * jinak by nekonečně zkoušel refresh dokola, kdyby request selhával jako UNAUTHORIZED i
   * s čerstvým tokenem (např. účet mezitím zanikl).
   */
  private suspend fun <T> executeAttempt(
    query: String,
    variables: JsonObject,
    responseSerializer: KSerializer<GraphQlResponse<T>>,
    allowRecovery: Boolean,
    readTimeoutSeconds: Long? = null,
  ): T {
    // validAccessToken() token podle potřeby rovnou obnoví — čekat s obnovou na chybu ze
    // serveru nejde, prošlý token odbaví server jako anonyma bez jediné chyby (viz tam).
    val token = authRepository.validAccessToken()
    val requestBody = json.encodeToString(GraphQlRequest(query, variables)).toRequestBody(jsonMediaType)

    val builder = Request.Builder().url("${ApiConfig.BASE_URL}/graphql").post(requestBody)
    token?.let { builder.header("Authorization", "Bearer $it") }

    // Delší timeout jen pro dotaz, který na serveru řetězí pomalé cizí služby — newBuilder sdílí
    // pool spojení i interceptory, mění jen tenhle jeden hovor.
    val callClient = readTimeoutSeconds?.let { client.newBuilder().readTimeout(it, TimeUnit.SECONDS).build() } ?: client
    callClient.newCall(builder.build()).execute().use { response ->
      if (!response.isSuccessful) {
        throw TransportException("GraphQL požadavek selhal (${response.code})")
      }
      val parsed = json.decodeFromString(responseSerializer, response.body!!.string())
      if (!parsed.errors.isNullOrEmpty()) {
        val first = parsed.errors.first()
        // Vypršelý/neplatný access token vypadá pro server stejně jako "nikdy nepřihlášen"
        // (JwtAuthenticationFilter) — reagujeme proto na klasifikaci chyby, ne na konkrétní
        // *_REQUIRES_LOGIN kód, aby recovery fungovala pro libovolný chráněný dotaz.
        if (token != null && allowRecovery && first.extensions?.classification == "UNAUTHORIZED"
          && authRepository.recoverFromUnauthorized(token)
        ) {
          return executeAttempt(query, variables, responseSerializer, allowRecovery = false, readTimeoutSeconds)
        }
        throw GraphQlAppException(
          first.extensions?.code,
          first.extensions?.params ?: emptyList(),
          parsed.errors.joinToString("; ") { it.message },
          first.extensions?.existingId?.let { existingIdOf(it) },
        )
      }
      return parsed.data ?: throw TransportException("Prázdná odpověď od serveru")
    }
  }
}

/**
 * `extensions.existingId` chodí ze serveru jako číslo, klient s id pracuje jako se `String`
 * (tak je má i `Store.id`). Nečíselný/chybějící tvar se tiše zahodí — je to jen nabídka
 * "použij existující obchod", ne něco, na čem by chybová hláška stála.
 */
private fun existingIdOf(element: JsonElement): String? {
  val primitive = element as? JsonPrimitive ?: return null
  return primitive.content.takeIf { it.isNotBlank() && it != "null" }
}
