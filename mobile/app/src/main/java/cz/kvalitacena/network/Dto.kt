package cz.kvalitacena.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class OtpRequestBody(val email: String)

@Serializable
data class OtpRequestResponse(val challengeUid: String, val expiresInSec: Long, val resendAfterSec: Long)

/**
 * [termsAccepted] se vyžaduje jen při JIT registraci nového účtu (docs/soukromi.md, "GDPR") —
 * backend ho ignoruje, pokud e-mail už patří existujícímu účtu (přihlášení, ne registrace).
 */
@Serializable
data class OtpVerifyBody(val challengeUid: String, val code: String, val email: String, val termsAccepted: Boolean)

@Serializable
data class RefreshBody(val refreshToken: String? = null)

/**
 * [expiresInSec] je životnost PŘILOŽENÉHO access tokenu (server `TokenResponse`), ne refresh
 * tokenu — appka podle ní obnovuje preventivně, viz `AuthRepository.validAccessToken`. Výchozí
 * hodnota drží appku funkční proti serveru, který pole ještě neposílá (jen lokální vývoj —
 * v produkci `ClientVersionFilter` starou kombinaci nepustí); odpovídá výchozímu
 * `app.jwt.access-token-ttl: PT10M`.
 */
@Serializable
data class TokenResponse(
  val accessToken: String,
  val refreshToken: String? = null,
  val newUser: Boolean = false,
  val expiresInSec: Long = 600,
)

@Serializable
data class Brand(val id: String, val name: String, val slug: String)

/**
 * [sortOrder] je pořadí SOUROZENCŮ v jedné větvi stromu (backend `schema.graphqls`, `type
 * Category`), ne globální řazení — jen `CategoryTree` (ui/common/CategoryTree.kt) ho čte, proto
 * default 0 pro dotazy, které ho neselectují (Product.category fragment v [GraphQlClient]).
 */
@Serializable
data class Category(val id: String, val name: String, val slug: String, val path: String, val sortOrder: Int = 0)

@Serializable
data class RetailChain(
  val id: String,
  val name: String,
  val chainType: String,
  // Vyplněné jen v dotazech, které o ně žádají (akce z letáku, našeptávač řetězců).
  val country: String? = null,
  val aliases: List<String> = emptyList(),
)

@Serializable
data class Store(
  val id: String,
  val chain: RetailChain? = null,
  val name: String,
  val street: String? = null,
  val city: String,
  val postalCode: String? = null,
  val country: String,
  // Nullable — provozovna zadaná bez GPS (zápis doma) může souřadnice dosud nemít
  // (docs/datovy-model.md, "Identita provozovny").
  val lat: Double? = null,
  val lon: Double? = null,
  val geoSource: String = "COMMUNITY",
  val ico: String? = null,
  // Odkaz na stránku provozovny (u řetězce) — volitelný, jako street/city jde přes
  // core.store_user_edit (docs/datovy-model.md).
  val url: String? = null,
  // Uživatelská vrstva nad globálními daty (docs/datovy-model.md) — konsolidační job zatím
  // neběží, takže verified je v etapě 1 vždy false.
  val verified: Boolean = false,
  val editedByMe: Boolean = false,
  // Provozovna od nedůvěryhodného autora čeká na potvrzení dalších přispěvatelů — vidí ji
  // jen autor (docs/reputace.md).
  val pendingConfirmation: Boolean = false,
  // Jen v detailu (STORE_DETAIL_FIELDS) — hledání/výběr obchodu je nežádá.
  val photos: List<Photo> = emptyList(),
)

/**
 * Fotka zboží nebo provozovny (core.media). url/thumbnailUrl jsou cesty na backend REST
 * (MediaController), appka si je musí složit s [ApiConfig.BASE_URL] — viz [Photo.fullUrl]/
 * [Photo.thumbUrl].
 */
@Serializable
data class Photo(
  val id: String,
  val url: String,
  val thumbnailUrl: String,
  val width: Int,
  val height: Int,
  val caption: String? = null,
  // Nahrál ji přihlášený uživatel — smí ji smazat a upravit popisek.
  val mine: Boolean = false,
  // Skrytá po nahlášení (docs/reputace.md) — vidí ji dál už jen autor.
  val hidden: Boolean = false,
  val attribution: String = "",
  // ITEM/LABEL/OTHER (docs/datovy-model.md) — enumy se tu mapují ručně na String, appka
  // z GraphQL schématu typy negeneruje (kořenový CLAUDE.md).
  val kind: String = "OTHER",
  // Jazyk obalu/etikety na fotce; null = neurčeno (fotky provozoven a všechno nahrané dřív,
  // než appka jazyk sledovala). U LABEL je to podstata věci — je to fotka TEXTU složení.
  val lang: String? = null,
) {
  fun fullUrl(): String = ApiConfig.BASE_URL + url
  fun thumbUrl(): String = ApiConfig.BASE_URL + thumbnailUrl
}

/**
 * Přepočet do zobrazovací měny kurzem ČNB platným k danému dni (docs/lokalizace.md, "Kurzovní
 * lístek a zobrazovací měna") — appka ho posílá jen tehdy, když si uživatel zvolil jinou měnu
 * než "měnu obchodu" (viz DisplayCurrencyInterceptor); jinak je pole vždy null a appka ukáže originál.
 */
@Serializable
data class ConvertedPrice(
  val amount: Double,
  val currency: String,
  val rateDate: String,
)

@Serializable
data class PriceCurrent(
  val store: Store,
  val priceKind: String,
  val unitPrice: Double? = null,
  val priceAmount: Double? = null,
  val nObs: Int,
  val nEff: Double,
  val lastObservedAt: String? = null,
  val confidence: String,
  // ISO-4217 kód (docs/lokalizace.md) — vždy vyplněné, appka ho nesmí nahradit natvrdo "Kč".
  val currency: String,
  val converted: ConvertedPrice? = null,
  // MAX(promoValidTo) napříč observacemi buňky (jen PROMO) — vypršelou akci server do
  // Product.prices vůbec nevrátí (docs/datovy-model.md), takže je-li vyplněné, akce ještě platí.
  val promoValidTo: String? = null,
)

@Serializable
data class Product(
  val id: String,
  // Název v jazyce requestu (Accept-Language). Když ho zboží v tom jazyce nemá, přijde
  // nejbližší náhrada a nameLang řekne, o jaký jazyk doopravdy jde (docs/lokalizace.md).
  val name: String,
  val nameLang: String? = null,
  // Jen v detailu (PRODUCT_DETAIL_FIELDS) — všechny známé názvy po jazycích, jazyk requestu
  // první; formulář z nich plní sekci ostatních jazyků.
  val names: List<ProductName> = emptyList(),
  val brand: Brand? = null,
  val category: Category,
  val unitBase: String,
  val netContentValue: Double? = null,
  // Server nese gramáž/objem z OFF v G/ML (OffNetContentConverter) — bez téhle jednotky by šla
  // editace zboží (ProductFormViewModel) předvyplnit špatně (past OFF kandidáta, CLAUDE.md).
  val netContentUom: String? = null,
  val netContentBase: Double,
  val piecesInPack: Int? = null,
  val isVariableWeight: Boolean,
  val status: String,
  // Druhová položka bez čárového kódu — viz docs/reputace.md, "Zboží bez čárového kódu".
  val isGeneric: Boolean = false,
  // EAN/OFF jsou GLOBAL, bezkódové zboží patří řetězci nebo jedné provozovně. LEGACY_GLOBAL
  // označuje starší nejednoznačné položky zachované kvůli historii.
  val catalogScope: String = "GLOBAL",
  // USER/RECEIPT/AGENT/LEAFLET — RECEIPT je „zboží z účtenky" ze zveřejněného nespárovaného
  // řádku, bez ověřených náležitostí (docs/reputace.md, „Zboží z účtenky"). AGENT (z úředního
  // nálezu) a LEAFLET (z akčního letáku, potvrdil moderátor) appka nijak neodlišuje, kreslí je
  // jako běžné zboží — stejně jako neznámou budoucí hodnotu (isReceiptItem v ui/common/ReceiptItem.kt).
  val createdVia: String = "USER",
  val scopeChain: RetailChain? = null,
  val scopeStore: Store? = null,
  val prices: List<PriceCurrent> = emptyList(),
  // Jen v detailu (PRODUCT_DETAIL_FIELDS) — productByCode je nežádá, viz GraphQlClient.
  val gtin: String? = null,
  val stats: ProductStats? = null,
  val quality: ProductQuality? = null,
  val myQualityRating: Int? = null,
  // Počet recenzí S TEXTEM (na rozdíl od quality.count, který počítá i hodnocení bez textu).
  val reviewCount: Int = 0,
  val myReviewText: String? = null,
  val externalLinks: List<ExternalLink> = emptyList(),
  // Uživatelská vrstva nad globálními daty (docs/datovy-model.md) — konsolidační job zatím
  // neběží, takže verified je v etapě 1 vždy false.
  val verified: Boolean = false,
  val editedByMe: Boolean = false,
  // Jen v detailu — vlastní poslední zápisy ("Vaše cena"), viz PRODUCT_DETAIL_FIELDS.
  val myPrices: List<MyPrice> = emptyList(),
  // Jen v detailu — fotky zboží (core.media), první (nejnižší sortOrder) je hlavní.
  val photos: List<Photo> = emptyList(),
  val catalogSource: String = "COMMUNITY",
  val catalogAttribution: String? = null,
  val externalImage: ExternalProductImage? = null,
  // Obal i etiketa z OFF ve všech jazycích, které OFF má; jazyk requestu první.
  val externalImages: List<ExternalProductImage> = emptyList(),
  // Jen v detailu — jak zboží tisknou obchody na účtenku (core.product_store_label).
  val storeLabels: List<ProductStoreLabel> = emptyList(),
  // Aktivní upozornění (docs/upozorneni.md) — pořadí určuje server: HIGH, negativní, nejnovější.
  // Chodí s PRODUCT_FIELDS, ať je má i výsledek skenu (productLookupByCode), ne jen detail.
  val notices: List<ProductNotice> = emptyList(),
  // Nejzávažnější z [notices] pro ikonku u fotky; null = žádné upozornění.
  val noticeBadge: NoticeBadge? = null,
  // Jen v detailu — běžící a budoucí akce z letáků (docs/letaky.md). Oznámení řetězce, ne cena
  // z regálu: s [prices] ani s grafem se nikdy nemíchá. Pořadí podle začátku platnosti určuje server.
  val announcements: List<PriceAnnouncement> = emptyList(),
)

/**
 * Název zboží v jednom jazyce i s tím, odkud je (docs/lokalizace.md). `lang` je null jen
 * u "hlavního" názvu ze starého OFF snapshotu, kde jazyk poznat nejde. `source` je
 * COMMUNITY/OPEN_FOOD_FACTS — enumy se tu jako všude jinde mapují ručně na String.
 */
@Serializable
data class ProductName(
  val lang: String? = null,
  val name: String,
  val source: String = "COMMUNITY",
  val editedByMe: Boolean = false,
)

@Serializable
data class ExternalProductImage(
  val url: String,
  val thumbnailUrl: String,
  // ITEM = obal, LABEL = etiketa se složením — táž osa jako u vlastních fotek (Photo.kind).
  val kind: String = "ITEM",
  // Jazyk obalu na fotce; null u snapshotů stažených dřív, než OFF jazykové varianty ukládal.
  val lang: String? = null,
  val attribution: String,
)

@Serializable
data class ExternalProductCandidate(
  val code: String, val name: String? = null, val nameLang: String? = null,
  val names: List<ProductName> = emptyList(), val brandName: String? = null,
  val category: Category? = null, val unitBase: String? = null,
  val netContentValue: Double? = null, val netContentUom: String? = null,
  val image: ExternalProductImage? = null, val images: List<ExternalProductImage> = emptyList(),
  val sourceUrl: String = "", val attribution: String = "",
)

@Serializable
data class ProductLookupResult(
  val status: String,
  val product: Product? = null,
  val candidate: ExternalProductCandidate? = null,
)

/** "Vaše cena" — poslední vlastní zápis přihlášeného uživatele, i dřív než ho zpracuje agregace. */
@Serializable
data class MyPrice(
  val store: Store,
  val priceKind: String,
  val priceAmount: Double,
  val unitPrice: Double? = null,
  val observedAt: String,
  val currency: String,
  val converted: ConvertedPrice? = null,
  val promoValidFrom: String? = null,
  val promoValidTo: String? = null,
)

/**
 * Akce z akčního letáku u zboží (`Product.announcements`, docs/letaky.md) — výrok řetězce
 * o běžící nebo budoucí ceně, kterou zveřejnil moderátor. Nikdo ji neviděl v regále, proto má
 * v UI vlastní blok a nikdy se nemíchá s [PriceCurrent] ani s grafem.
 *
 * [priceAmount] je u MULTIBUY součet za [multibuyQty] kusů (= [multibuyTotal]), stejně jako
 * u zápisu ceny. [unitPrice] je cena za kg/l/ks ze snapshotu gramáže. [converted] je přepočet
 * JEN [unitPrice] do zobrazovací měny (kurz k začátku platnosti, u budoucí akce k dnešku) —
 * ostatní částky přepočítává `announcementDisplay` (ui/detail/PriceAnnouncementLogic.kt).
 * Data jsou holé ISO dny `yyyy-MM-dd`. Enumy jako všude jinde ručně na String: [priceKind]
 * PROMO/CLUB_CARD/MULTIBUY, [quantityBasis] PACKAGE/PER_KG/PER_L, [origin] LEAFLET.
 */
@Serializable
data class PriceAnnouncement(
  val id: String,
  val chain: RetailChain,
  val priceAmount: Double,
  val currency: String,
  val priceKind: String,
  val quantityBasis: String = "PACKAGE",
  val multibuyQty: Int? = null,
  val multibuyTotal: Double? = null,
  val regularPrice: Double? = null,
  val unitPrice: Double? = null,
  val converted: ConvertedPrice? = null,
  val validFrom: String,
  val validTo: String,
  val origin: String = "LEAFLET",
)

/** Lehčí varianta Product pro řádek seznamu hledání — bez cen a bez agregátů (ty jsou na ProductSearchItem). */
@Serializable
data class ProductSummary(
  val id: String,
  val name: String,
  val brand: Brand? = null,
  val category: Category,
  // Gramáž/objem do řádku seznamu — z fotky ani z názvu nejde poznat 0,5 l od 1,5 l
  // (ui/common/NetContent.kt). Vždycky dvojice hodnota+jednotka, samotné číslo nic neznamená
  // (kořenový CLAUDE.md); u váhového zboží se místo ní ukáže "na váhu".
  // Význam ceny pro dopárování zboží z účtenky (ui/detail/ReceiptItemRematch.kt); null = starší server.
  val unitBase: String? = null,
  val netContentValue: Double? = null,
  val netContentUom: String? = null,
  val isVariableWeight: Boolean = false,
  val isGeneric: Boolean = false,
  // Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —
  // docs/reputace.md, "Zboží bez čárového kódu".
  val status: String = "ACTIVE",
  val catalogScope: String = "GLOBAL",
  // Stejné jako Product.createdVia — řádek seznamu kreslí zboží z účtenky se štítkem.
  val createdVia: String = "USER",
  val scopeChain: RetailChain? = null,
  val scopeStore: Store? = null,
  val verified: Boolean = false,
  val editedByMe: Boolean = false,
  // Miniatura v řádku — priorita zdroje: vlastní fotka > OFF > zástupná ikona (ui/common/ProductThumb.kt).
  val photos: List<Photo> = emptyList(),
  val externalImage: ExternalProductImage? = null,
  // Ikonka upozornění u miniatury (docs/upozorneni.md) — null = žádné aktivní upozornění.
  val noticeBadge: NoticeBadge? = null,
)

/**
 * Řádek nabídky z plného zboží — `productLookupByCode` vrací [Product], nabídky (formulář zboží,
 * hledání u řádku účtenky) kreslí [ProductSummary].
 */
fun Product.toSummary() = ProductSummary(
  id = id,
  name = name,
  brand = brand,
  category = category,
  unitBase = unitBase,
  netContentValue = netContentValue,
  netContentUom = netContentUom,
  isVariableWeight = isVariableWeight,
  isGeneric = isGeneric,
  status = status,
  catalogScope = catalogScope,
  createdVia = createdVia,
  scopeChain = scopeChain,
  scopeStore = scopeStore,
  verified = verified,
  editedByMe = editedByMe,
  photos = photos,
  externalImage = externalImage,
  noticeBadge = noticeBadge,
)

/**
 * Veřejné upozornění ke zboží (docs/upozorneni.md) — stažení z prodeje, nález úřadu, výsledek
 * testu, ocenění. Zveřejňuje ho výhradně moderátor podle zdroje ([sourceUrl] je u zveřejněného
 * povinné). Enumy se jako všude jinde mapují ručně na String: [kind]
 * RECALL/AUTHORITY_FINDING/TEST_POSITIVE/TEST_NEGATIVE/AWARD, [sentiment] POSITIVE/NEGATIVE,
 * [severity] HIGH/INFO (HIGH = nejíst/nepoužívat, vrátit — jen u RECALL). Neznámá budoucí
 * hodnota se kreslí jako obecné upozornění (ui/common/ProductNoticeLogic.kt).
 *
 * Data jsou ISO řetězce: [validFrom]/[validUntil]/[sourcePublishedAt] den `yyyy-MM-dd`,
 * [publishedAt] okamžik. [validUntil] null = bez konce platnosti. Defaulty kvůli tomu, aby
 * chybějící nepovinné pole neshodilo deserializaci (GraphQlFragmentContractTest).
 */
@Serializable
data class ProductNotice(
  val id: String,
  val kind: String,
  val sentiment: String,
  val severity: String = "INFO",
  val lang: String? = null,
  val title: String,
  val body: String,
  val sourceUrl: String = "",
  val sourceName: String? = null,
  val sourcePublishedAt: String? = null,
  val validFrom: String? = null,
  val validUntil: String? = null,
  val publishedAt: String? = null,
  val links: List<ProductNoticeLink> = emptyList(),
  /**
   * Jazyk originální stránky zdroje (null = neznámý). Liší-li se od jazyka appky, karta řekne,
   * že si stránku uživatel může přeložit v prohlížeči — appka ani server zdroj nepřekládají.
   */
  val sourceLang: String? = null,
  /** Země zdroje (ISO 3166-1 alpha-2, `EU` = celoevropský zdroj) — filtr „Země zdroje". */
  val country: String = "",
  /** Kořenová kategorie nálezu (filtr „Kategorie"); null = ostatní. */
  val category: Category? = null,
  /** Úřední zdroj — jen takový nález server zveřejní automaticky, ostatní zveřejňuje moderátor. */
  val official: Boolean = false,
)

/**
 * Vazba upozornění na zboží a/nebo řetězec — veřejně jen potvrzené. Jen [chain] = problém
 * řetězce bez konkrétního zboží; [chain] u zboží = týká se jen prodejen toho řetězce.
 * [lotText] je šarže/datum minimální trvanlivosti přesně podle zdroje, null = celé zboží.
 */
@Serializable
data class ProductNoticeLink(
  val id: String,
  val product: ProductSummary? = null,
  /**
   * Vazba je na zboží, i když ho čtenář nevidí ([product] je pak null) — „jen řetězec" se pozná
   * podle tohohle, ne podle `product == null`. Výchozí true: chybějící pole nesmí udělat
   * ze stažení jednoho výrobku varování před celým řetězcem.
   */
  val hasProduct: Boolean = true,
  val chain: RetailChain? = null,
  val lotText: String? = null,
)

/** Nejzávažnější aktivní upozornění zboží — jen pro ikonku u fotky v seznamech. */
@Serializable
data class NoticeBadge(val sentiment: String, val severity: String = "INFO")

@Serializable
data class ProductNoticeResult(
  val items: List<ProductNotice> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

/**
 * Upozornění ke zboží přihlášeného uživatele (`myNoticeMatches`) — zboží z jeho vlastních zápisů
 * cen a potvrzených řádků účtenek, počítané serverem na vyžádání. [product] je zboží uživatele
 * (s jeho osobní vrstvou katalogu); null, když ho uživatel už nevidí (skryté, zamítnuté). Jedno
 * upozornění může přijít víckrát — pro každé dotčené zboží zvlášť.
 */
@Serializable
data class OwnNoticeMatch(
  val notice: ProductNotice,
  val product: ProductSummary? = null,
  /**
   * Kdy se upozornění začalo týkat tohoto zboží — novější ze zveřejnění a potvrzení vazby
   * (moderátor ji může potvrdit až po zveřejnění). Od něj se počítá „Nové", ne od `publishedAt`.
   */
  val matchedAt: String? = null,
)

@Serializable
data class ProductStats(
  val observationCount: Int,
  val storeCount: Int,
  val lastObservedAt: String? = null,
  val bestPrice: Double? = null,
  val bestUnitPrice: Double? = null,
  val cheapestStore: Store? = null,
  // Měna bestPrice/bestUnitPrice — null jen když je bestPrice null (docs/lokalizace.md).
  val bestPriceCurrency: String? = null,
  val bestPriceConverted: ConvertedPrice? = null,
)

/** Průměr hvězdiček 1,00–5,00 (5 nejlepší). average je null, dokud nikdo nehodnotil. */
@Serializable
data class ProductQuality(
  val average: Double? = null,
  val count: Int = 0,
)

/**
 * Jedna recenze pod zbožím (docs/soukromi.md, "Podepsaná recenze") — autor je tu VŽDY vidět,
 * na rozdíl od zbytku appky, kde se autor objevuje jen v moderátorském pohledu.
 */
@Serializable
data class ProductReview(
  val id: String,
  val stars: Int,
  val text: String,
  val authorPublicUid: String,
  // Vykreslené jméno autora — přezdívka (je-li veřejná), jinak lokalizovaný handle. Vždy s "#číslo".
  val authorName: String,
  val createdAt: String,
  // Null, pokud text po napsání nebyl upraven — appka tím rozliší štítek "upraveno".
  val updatedAt: String? = null,
  val mine: Boolean = false,
)

@Serializable
data class ProductReviewResult(
  val items: List<ProductReview> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
  // Anonym texty nevidí (docs/reputace.md, T1) — items je pak vždy prázdné bez ohledu na totalCount.
  val loginRequired: Boolean = false,
)

/** Návratový typ saveProductReviewText/deleteProductReviewText — ať appka nemusí přenačítat celý produkt. */
@Serializable
data class MyProductReview(
  val stars: Int,
  val text: String? = null,
  val updatedAt: String? = null,
)

@Serializable
data class ExternalLink(
  val kind: String,
  val label: String,
  val url: String,
  val attribution: String,
)

/** Řádek seznamu hledání — agregáty v rozsahu zvoleného filtru (obchod/město), viz backend ProductSearchItem. */
@Serializable
data class ProductSearchItem(
  val product: ProductSummary,
  val observationCount: Int,
  val bestPrice: Double? = null,
  val bestUnitPrice: Double? = null,
  val cheapestStore: Store? = null,
  val bestPriceObservations: Int? = null,
  val lastObservedAt: String? = null,
  val qualityAverage: Double? = null,
  val qualityCount: Int = 0,
  // Měna bestPrice/bestUnitPrice — null jen když je bestPrice null (docs/lokalizace.md).
  val currency: String? = null,
  val converted: ConvertedPrice? = null,
  val convertedUnit: ConvertedPrice? = null,
)

@Serializable
data class ProductSearchResult(
  val items: List<ProductSearchItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

@Serializable
data class SearchFacets(
  val stores: List<Store> = emptyList(),
  val cities: List<String> = emptyList(),
)

@Serializable
data class PricePoint(
  val day: String,
  val priceAmount: Double? = null,
  val unitPrice: Double,
  val nObs: Int,
  val storeCount: Int,
  // Kurz PLATNÝ K "day", NIKDY dnešní (docs/lokalizace.md) — jinak by graf v USD mísil pohyb
  // ceny s pohybem kurzu. Null, dokud appka řadu nepřepočítává (viz PriceHistory.displayCurrency).
  val convertedUnitPrice: Double? = null,
  val convertedPriceAmount: Double? = null,
)

@Serializable
data class PriceHistory(
  val priceKind: String,
  val store: Store? = null,
  val days: Int,
  // VŽDY vyplněná (docs/lokalizace.md) — bez storeId je to měna s nejvíc záznamy za dané období.
  val currency: String,
  // Vyplněná, jen když appka řadu skutečně přepočítala (X-Display-Currency).
  val displayCurrency: String? = null,
  val rateAttribution: String? = null,
  val points: List<PricePoint> = emptyList(),
)

/** Veřejná identita přihlášeného uživatele — bez e-mailu a bez DB id (docs/soukromi.md). */
@Serializable
data class Viewer(
  val publicHandle: String,
  val displayName: String? = null,
  val createdAt: String,
  // Práh důvěry (docs/reputace.md) — vysvětluje, proč nový obchod/zboží zatím vidí jen viewer sám.
  val trusted: Boolean = false,
  // Země účtu, společná pro všechna zařízení (CountrySync) — null, dokud si ji uživatel nenastaví.
  val country: String? = null,
  // Vyplněné jen v dotazech, které o něj request (viz GraphQlClient.me/updateProfile/deleteAvatar).
  val profile: Profile? = null,
)

/**
 * Jeden řádek matice viditelnosti — existence záznamu (field, audience) znamená, že dané pole
 * je pro dané publikum viditelné (docs/soukromi.md, "Profil uživatele a viditelnost"). `field`
 * je jedna z FIRST_NAME/LAST_NAME/DISPLAY_NAME/CONTACT_EMAIL/PHONE/AVATAR, `audience` PUBLIC
 * nebo FRIENDS — appka zatím typy ze schématu negeneruje (network/Dto.kt mapuje enumy ručně na
 * String, viz CLAUDE.md).
 */
@Serializable
data class ProfileFieldAudience(
  val field: String,
  val audience: String,
)

/**
 * Profil přihlášeného uživatele — jméno, příjmení, telefon, kontaktní e-mail (nepovinné,
 * šifrované na backendu), avatar, viditelnost (docs/soukromi.md, "Profil uživatele a
 * viditelnost"). Vždy plný pohled vlastníka, nikdy filtrovaný podle `visibility`.
 */
@Serializable
data class Profile(
  val firstName: String? = null,
  val lastName: String? = null,
  val phone: String? = null,
  val contactEmail: String? = null,
  // Přihlašovací e-mail; mění se VÝHRADNĚ přes /api/auth/email/change (OTP na novou adresu).
  val loginEmail: String,
  val visibility: String = "ANONYMOUS",
  val visibleFields: List<ProfileFieldAudience> = emptyList(),
  val avatar: Photo? = null,
)

/** Patch nad auth.user_profile (+ app_user.display_name) — null u pole znamená "nezměněno". */
@Serializable
data class UpdateProfileInput(
  val firstName: String? = null,
  val clearFirstName: Boolean = false,
  val lastName: String? = null,
  val clearLastName: Boolean = false,
  val displayName: String? = null,
  val clearDisplayName: Boolean = false,
  val phone: String? = null,
  val clearPhone: Boolean = false,
  val contactEmail: String? = null,
  val clearContactEmail: Boolean = false,
  val visibility: String? = null,
  // null nechá matici beze změny, JAKÝKOLI seznam (i prázdný) ji celou nahradí.
  val visibleFields: List<ProfileFieldAudience>? = null,
)

// --- REST DTO pro změnu přihlašovacího e-mailu (/api/auth/email/change/*, ne GraphQL) ---

@Serializable
data class EmailChangeRequestBody(val email: String)

@Serializable
data class EmailChangeConfirmBody(val challengeUid: String, val code: String, val email: String)

// --- REST DTO pro výmaz účtu (/api/me/delete/*, ne GraphQL) — docs/soukromi.md, "GDPR" ---

@Serializable
data class AccountDeleteConfirmBody(val challengeUid: String, val code: String)

/**
 * Jeden řádek formuláře: druh ceny + částka. `priceKind` schválně BEZ Kotlin defaultu —
 * `encodeDefaults = false` (kotlinx.serialization výchozí, `GraphQlClient.json` ho nemění) by
 * hodnotu rovnou defaultu do JSONu vůbec nezakódoval, a server na `priceKind` v každém řádku
 * spoléhá vždy, ne jen když je jiný než REGULAR.
 */
@Serializable
data class ObservationPriceInput(
  val priceKind: String,
  val priceAmount: Double? = null,
  val multibuyQty: Int? = null,
  val multibuyTotal: Double? = null,
  // Platnost akce (jen PROMO, docs/datovy-model.md) — obě nepovinné, promoValidFrom nesmí
  // být v budoucnu (server to validuje, appka jen zrcadlí).
  val promoValidFrom: String? = null,
  val promoValidTo: String? = null,
)

/**
 * Víc cen z jedné cenovky (běžná + klubová + …) jedním voláním — `docs/datovy-model.md`,
 * "core.price_observation je jádro aplikace". Kolize jediného druhu ceny shodí celou dávku.
 */
@Serializable
data class SubmitObservationsInput(
  val productId: String,
  val storeId: String,
  // Napsaná varianta názvu se započítá jako alias až spolu s úspěšnou observací.
  val productAlias: String? = null,
  val quantityBasis: String = "PACKAGE",
  // Kdy uživatel cenu viděl — chybí-li, backend dosadí now() (docs/datovy-model.md,
  // observed_at ≠ created_at). ISO-8601 DateTime, ne jen den — web protějšek:
  // price-rows.ts toObservedAtIso().
  val observedAt: String? = null,
  val prices: List<ObservationPriceInput>,
  // Náhodné UUID tohoto odeslání — při opakování (ztracená odpověď, fronta) jde znovu stejné
  // a server dávku nezapíše podruhé (schema.graphqls, SubmitObservationsInput.clientSubmissionId).
  val clientSubmissionId: String? = null,
)

@Serializable
data class StoreSearchResult(
  val items: List<Store> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

/** Kandidát ze serveru OpenStreetMap Nominatim — nic z tohohle se neukládá kromě lat/lon/osmRef zvoleného kandidáta. */
@Serializable
data class GeocodeCandidate(
  val lat: Double,
  val lon: Double,
  val displayName: String,
  val osmRef: String,
  /** Země bodu — u `searchOtherCountries` se může lišit od hledané. */
  val country: String? = null,
)

@Serializable
data class GeocodeResult(
  /** `UNAVAILABLE` = Nominatim neodpověděl; prázdní kandidáti pak neznamenají neznámou adresu. */
  val status: String = "OK",
  val candidates: List<GeocodeCandidate> = emptyList(),
  /** Obce k adrese, kterou OSM nezná — jen střed pro mapu, ne poloha obchodu. */
  val areas: List<GeocodeCandidate> = emptyList(),
  val attribution: String,
)

/**
 * Provozovna nalezená v OpenStreetMap (Overpass) — nabídka k založení obchodu, který appka ve
 * vlastním katalogu nezná. Na rozdíl od [GeocodeCandidate] nese i název a adresu, takže
 * potvrzený kandidát předvyplní celý formulář; uložený obchod pak dostane
 * `dataOrigin = OSM_DERIVED` (docs/datovy-model.md).
 *
 * `distanceMeters` je od ZAOKROUHLENÉ polohy, kterou zná server — klient si ji přepočítá
 * přesněji sám (ui/common/GeoDistance.kt).
 */
@Serializable
data class OsmStoreCandidate(
  val name: String,
  val street: String? = null,
  val city: String? = null,
  val postalCode: String? = null,
  val country: String? = null,
  val lat: Double,
  val lon: Double,
  val osmRef: String,
  val distanceMeters: Double = 0.0,
  // Tag brand/operator — jen k předvyplnění NAŠEPTÁVAČE řetězců, ne k zakládání nového řetězce.
  val brand: String? = null,
)

@Serializable
data class OsmStoreCandidateResult(
  // "OK" = dotaz proběhl (prázdné candidates znamenají, že v okolí opravdu nic není),
  // "UNAVAILABLE" = Overpass je mimo. Rozlišení je nutné, jinak by uživatel při výpadku
  // založil duplicitu obchodu, který v OSM dávno je.
  val status: String = "OK",
  val candidates: List<OsmStoreCandidate> = emptyList(),
  val attribution: String,
)

/** Opačný směr — souřadnice na adresu, pro tlačítko "Použít mou polohu" při editaci obchodu. */
@Serializable
data class ReverseGeocodeResult(
  // "OK" = Nominatim odpověděl (prázdná pole znamenají, že tu adresu nezná), "UNAVAILABLE" =
  // výpadek — formulář pak pole NESMÍ přepsat prázdnem (StoreFormViewModel.fillAddress).
  val status: String = "OK",
  val street: String? = null,
  val city: String? = null,
  val postalCode: String? = null,
  val country: String? = null,
  val osmRef: String? = null,
  val attribution: String = "",
)

/** Údaje o firmě z veřejného rejstříku ARES podle IČO — předvyplnění formuláře obchodu. */
@Serializable
data class CompanyInfo(
  val ico: String,
  val name: String,
  val street: String? = null,
  val city: String? = null,
  val postalCode: String? = null,
)

/**
 * Číselník zemí, které appka zná (app.i18n.country-currency/country-locale na backendu) —
 * mobilní protějšek webového CountryInfo (frontend/src/app/services/country-service.ts).
 */
@Serializable
data class CountryInfo(
  val code: String,
  val currency: String,
  val defaultLocale: String? = null,
)

/** Odpověď setLocale mutace — appka hodnoty jen zahodí, jde jí čistě o vedlejší efekt na serveru. */
@Serializable
data class SetLocaleResult(val locale: String, val country: String? = null)

@Serializable
data class CreateStoreInput(
  val name: String,
  val chainId: String? = null,
  val street: String? = null,
  val city: String,
  val postalCode: String? = null,
  val country: String = "CZ",
  val ico: String? = null,
  val lat: Double? = null,
  val lon: Double? = null,
  val geoSource: String? = null,
  val osmRef: String? = null,
  // "OSM_DERIVED" u obchodu založeného z potvrzeného kandidáta nearbyOsmStores — tedy když
  // z OpenStreetMap pochází i název a adresa, ne jen souřadnice (docs/datovy-model.md).
  val dataOrigin: String? = null,
  val url: String? = null,
)

@Serializable
data class CreateProductInput(
  val name: String,
  // Jazyk primárního názvu; null = jazyk requestu. Server jazyk nikdy nehádá z textu
  // (docs/lokalizace.md) — zná ho klient.
  val nameLang: String? = null,
  // Názvy v DALŠÍCH jazycích; duplicita s nameLang je validační chyba.
  val names: List<ProductNameInput> = emptyList(),
  val brandName: String? = null,
  val categoryId: String,
  val unitBase: String,
  val netContentValue: Double? = null,
  val netContentUom: String? = null,
  val piecesInPack: Int? = null,
  val isVariableWeight: Boolean = false,
  // Povinné jen pro bezkódové zboží; server z něj odvodí rozsah řetězec/provozovna.
  val storeId: String? = null,
  val code: String? = null,
)

/**
 * Založení identity nad potvrzeným OFF kandidátem (`ProductLookupResult.status == OFF_CANDIDATE`)
 * — na rozdíl od CreateProductInput jsou name/categoryId/unitBase nepovinné (OFF je může dodat
 * sám); `null` znamená "dál dodává OFF", appka ho posílá jen pro pole, která uživatel skutečně
 * změnil (`ui/product/ProductFormViewModel.kt`, zrcadlo webu).
 */
@Serializable
data class CreateProductFromOffInput(
  val code: String,
  val name: String? = null,
  val nameLang: String? = null,
  val names: List<ProductNameInput> = emptyList(),
  val brandName: String? = null,
  val categoryId: String? = null,
  val unitBase: String? = null,
  val netContentValue: Double? = null,
  val netContentUom: String? = null,
  val piecesInPack: Int? = null,
  val isVariableWeight: Boolean = false,
)

/** Název zboží v jednom jazyce ve vstupu — vždy jde o DALŠÍ jazyk vedle name/nameLang. */
@Serializable
data class ProductNameInput(val lang: String, val name: String)

/** Patch nad core.product_user_edit — pole null = nezměněno (docs/datovy-model.md). */
@Serializable
data class UpdateProductInput(
  val name: String? = null,
  val nameLang: String? = null,
  val names: List<ProductNameInput> = emptyList(),
  val brandName: String? = null,
  val clearBrand: Boolean = false,
  val categoryId: String? = null,
  val unitBase: String? = null,
  val netContentValue: Double? = null,
  val netContentUom: String? = null,
  /** True smaže gramáž (net_content_base spadne na 1) — null u hodnoty znamená "nezměněno". */
  val clearNetContent: Boolean = false,
  val piecesInPack: Int? = null,
  val clearPiecesInPack: Boolean = false,
  val isVariableWeight: Boolean? = null,
)

/** Patch nad core.store_user_edit — pole null = nezměněno. */
@Serializable
data class UpdateStoreInput(
  val name: String? = null,
  val chainId: String? = null,
  val clearChain: Boolean = false,
  val street: String? = null,
  val clearStreet: Boolean = false,
  val city: String? = null,
  val postalCode: String? = null,
  val clearPostalCode: Boolean = false,
  val country: String? = null,
  val ico: String? = null,
  val clearIco: Boolean = false,
  val lat: Double? = null,
  val lon: Double? = null,
  val geoSource: String? = null,
  val osmRef: String? = null,
  val url: String? = null,
  val clearUrl: Boolean = false,
)

/** Zobrazovací měny a stav kurzovního lístku ČNB — pro atribuci v Nastavení (docs/lokalizace.md). */
@Serializable
data class FxInfo(
  val displayCurrencies: List<String> = emptyList(),
  val latestRateDate: String? = null,
  val attribution: String,
)

/** Výsledek flagRecord — kolik různých lidí záznam nahlásilo a jestli je teď skrytý. */
@Serializable
data class FlagResult(
  val flagCount: Int,
  val hidden: Boolean,
)

/**
 * Veřejná konfigurace zpětné vazby (`feedbackSettings`, docs/soukromi.md „Zpětná vazba") —
 * limity formuláře, odkaz na GitHub Issues a prahy nenápadné výzvy. Appka si poslední známou
 * hodnotu drží v `feedback/FeedbackPrefs`, bez signálu jede z ní (nebo z výchozích hodnot).
 */
@Serializable
data class FeedbackSettings(
  val githubIssuesUrl: String? = null,
  val minSubjectLength: Int,
  val maxSubjectLength: Int,
  val maxBodyLength: Int,
  val maxRatingCommentLength: Int,
  val promptAfterUses: Int,
  val promptAfterDays: Int,
  val promptSnoozeDays: Int,
  val promptMaxDismissals: Int,
)

/** Řádek seznamu vlastních vláken. [type]/[status] jako `String` — appka enumy ze schématu netypuje. */
@Serializable
data class FeedbackThreadSummary(
  val id: String,
  val type: String,
  val subject: String,
  val status: String,
  val createdAt: String,
  val lastActivityAt: String,
  val unreadCount: Int = 0,
)

/** [canWrite] `false` = funkce je uživateli zablokovaná; appka ukáže neutrální hlášku bez důvodu. */
@Serializable
data class FeedbackThreadPage(
  val items: List<FeedbackThreadSummary> = emptyList(),
  val totalCount: Int,
  val hasMore: Boolean,
  val unreadCount: Int,
  val canWrite: Boolean,
)

/** Zpráva ve vlákně — [authorKind] `USER`/`ADMIN`; správce je jen role, ne konkrétní účet. */
@Serializable
data class FeedbackMessage(
  val id: String,
  val authorKind: String,
  val body: String,
  val createdAt: String,
)

/** Technické údaje přiložené se souhlasem — [platform] doplní server z hlavičky X-Client-Kind. */
@Serializable
data class FeedbackTechInfo(
  val appVersion: String? = null,
  val platform: String? = null,
  val os: String? = null,
  val locale: String? = null,
)

/** Detail vlastního vlákna — načtení ho na serveru označí za přečtené. */
@Serializable
data class FeedbackThreadDetail(
  val id: String,
  val type: String,
  val subject: String,
  val status: String,
  val createdAt: String,
  val lastActivityAt: String,
  val techInfo: FeedbackTechInfo? = null,
  val messages: List<FeedbackMessage> = emptyList(),
  val canReply: Boolean,
)

@Serializable
data class FeedbackTechInfoInput(
  val appVersion: String? = null,
  val os: String? = null,
  val locale: String? = null,
)

/**
 * [techInfo] `null` = uživatel odškrtl „Přiložit technické údaje" — `Json` v [GraphQlClient]
 * výchozí hodnoty neposílá, takže pole v requestu vůbec nebude.
 */
@Serializable
data class CreateFeedbackThreadInput(
  val type: String,
  val subject: String,
  val body: String,
  val techInfo: FeedbackTechInfoInput? = null,
)

@Serializable
data class PriceObservation(
  val id: String,
  val priceAmount: Double,
  val unitPrice: Double? = null,
  val priceKind: String,
  val quantityBasis: String,
  val promoValidFrom: String? = null,
  val promoValidTo: String? = null,
  val observedAt: String,
  val status: String,
)

// --- Účtenky (docs/soukromi.md, „Účtenky"; docs/datovy-model.md, „Účtenky") ---

/**
 * Označení zboží na účtenkách jednoho řetězce nebo obchodu — sekce „Názvy na účtenkách"
 * v detailu zboží. [chainName] null = označení platí jen pro jeden obchod ([storeName]).
 */
@Serializable
data class ProductStoreLabel(
  val label: String,
  val chainName: String? = null,
  val storeName: String? = null,
  val lastSeenAt: String,
)

@Serializable
data class ReceiptLineCounts(
  val total: Int,
  val unmatched: Int,
  val suggested: Int,
  val matched: Int,
  val ignored: Int,
)

/**
 * Řádek účtenky. Enumy se jako všude jinde v appce mapují ručně na String (appka typy ze
 * schématu negeneruje, kořenový CLAUDE.md): [status] UNMATCHED/SUGGESTED/MATCHED/IGNORED,
 * [matchSource] CODE/LABEL/FUZZY/OFF/USER/NEW_PRODUCT/RECEIPT_ITEM (FUZZY je jen odhad podle
 * podobnosti názvu, docs/ai.md; RECEIPT_ITEM = zveřejněno bez spárování na „zboží z účtenky"),
 * [quantityUnit] PCS/KG/L. [unitPrice] je u váhového zboží cena za kg/l, ne
 * zaplacená částka ([lineTotal]). [labelDisplay] je čitelný název od workeru jen pro oči,
 * hledání a předvyplnění — párování se učí podle [labelRaw]; u starších účtenek chybí.
 * Název spárovaného zboží v něm není, ten je v [product].
 */
@Serializable
data class ReceiptLine(
  val id: String,
  val lineNo: Int,
  val labelRaw: String,
  val labelDisplay: String? = null,
  val internalCode: String? = null,
  val quantity: Double? = null,
  val quantityUnit: String = "PCS",
  val unitPrice: Double? = null,
  val lineTotal: Double? = null,
  val discountAmount: Double? = null,
  val priceKind: String = "REGULAR",
  // Druh ceny po slevě, kterou potvrzení zapíše (CLUB_CARD/PROMO/CLEARANCE) — podle zaškrtnutí
  // karty u účtenky; null bez slevy.
  val discountPriceKind: String? = null,
  val status: String,
  val matchSource: String? = null,
  val product: ProductSummary? = null,
  val observationId: String? = null,
  // Cena z řádku je zapsaná — platí i po pseudonymizaci, kdy observationId chybí (docs/soukromi.md).
  val confirmed: Boolean = false,
  // DUPLICATE_SAME_DAY, nebo kód chyby (ErrorCode), proč potvrzení cenu nezapsalo.
  val skipReason: String? = null,
  // Náhled z Open Food Facts u návrhu matchSource OFF — zboží zatím neexistuje, založí se
  // až potvrzením řádku (docs/ai.md, „Účtenky").
  val offCandidate: ExternalProductCandidate? = null,
  // Není zboží (záloha, vratný obal) — předem se nezaškrtne a server ho bez spárování
  // nezveřejní (RECEIPT_LINE_NOT_PRODUCT). Default kvůli starším odpovědím bez pole.
  val nonProduct: Boolean = false,
  // Vypadá na chybu čtení (chybí cena, množství × cena ≠ celkem, nečitelný název) — zvýrazní
  // se, když kontrolní součet účtenky nesedí (ReceiptLineSelection.kt).
  val suspicious: Boolean = false,
  // Upozornění ke spárovanému zboží, která se týkají TOHOTO nákupu — datum nákupu a řetězec
  // účtenky filtruje server (docs/upozorneni.md, „Vazby"). Prázdné bez spárovaného zboží.
  val notices: List<ProductNotice> = emptyList(),
)

/**
 * Předvyplnění formuláře nového zboží z řádku účtenky (`receiptLineProductDefaults`) — zdroj
 * RECEIPT/CATALOG/AI říká, jak moc tomu věřit; u AI formulář ukáže štítek „návrh". Gramáž
 * chodí vždy jako dvojice, u AI může přijít jen jednotka bez čísla.
 */
@Serializable
data class ReceiptLineProductDefaults(
  val name: String? = null,
  val code: String? = null,
  val category: Category? = null,
  val categorySource: String? = null,
  val netContentValue: Double? = null,
  val netContentUom: String? = null,
  val isVariableWeight: Boolean = false,
  val netContentSource: String? = null,
)

@Serializable
data class ReceiptLineProductDefaultsData(val receiptLineProductDefaults: ReceiptLineProductDefaults? = null)

/**
 * Naskenovaná účtenka — vidí ji jen vlastník. [lines] chodí jen v detailu (RECEIPT_DETAIL_FIELDS),
 * seznam si je nežádá. [imagePaths] jsou cesty REST `GET /api/receipts/{id}/images/{seq}`,
 * přístupné jen s Bearer tokenem vlastníka; po uplynutí retence jsou prázdné.
 */
@Serializable
data class Receipt(
  val id: String,
  val processingStatus: String,
  val reviewStatus: String,
  val createdAt: String,
  val processedAt: String? = null,
  val purchasedAt: String? = null,
  val storeNameRaw: String? = null,
  val storeAddressRaw: String? = null,
  val storeIcoRaw: String? = null,
  // Země obchodu doložená tiskem (DIČ); null = účtenka ji neprozradila.
  val storeCountryRaw: String? = null,
  val totalAmount: Double? = null,
  val currency: String? = null,
  // Měna vytištěná na účtence (null = currency je jen odvozená) a měna potvrzeného obchodu —
  // když se liší, ceny zveřejnit nejdou (Receipt.hasCurrencyMismatch).
  val printedCurrency: String? = null,
  val storeCurrency: String? = null,
  val conversion: ReceiptConversion? = null,
  // Kontrolní součet workeru MATCH/MISMATCH/UNKNOWN a součet položek, jak ho spočítal — jen
  // v detailu (RECEIPT_DETAIL_FIELDS), řídí upozornění nad seznamem řádků (docs/ai.md).
  // Neznámá hodnota se bere jako UNKNOWN: upozornit navíc je bezpečnější než mlčet.
  val sumStatus: String = "UNKNOWN",
  val computedTotal: Double? = null,
  // Nakoupeno s kartou obchodu (setReceiptLoyaltyCard) — jen v detailu; null = nevyplněno.
  val loyaltyCardUsed: Boolean? = null,
  val store: Store? = null,
  val suggestedStore: Store? = null,
  val imagePaths: List<String> = emptyList(),
  val imagesDeletedAt: String? = null,
  val unseen: Boolean = false,
  val lineCounts: ReceiptLineCounts,
  val lines: List<ReceiptLine> = emptyList(),
)

/** Kurz ke dni nákupu pro částku v závorce ([cz.kvalitacena.ui.receipt.ReceiptMoney]) — jen zobrazení. */
@Serializable
data class ReceiptConversion(val currency: String, val rate: Double, val rateDate: String)

/** [totalCount] platí pro zvolený filtr `myReceipts(filter:)`, [filterCounts] nese počty všech skupin. */
@Serializable
data class ReceiptPage(
  val items: List<Receipt>,
  val totalCount: Int,
  val hasMore: Boolean,
  val filterCounts: ReceiptFilterCounts,
)

/** Počet vlastních účtenek v každé skupině `ReceiptListFilter` (štítky filtru, výchozí volba). */
@Serializable
data class ReceiptFilterCounts(val all: Int, val toReview: Int, val processing: Int, val done: Int, val failed: Int)

@Serializable
data class ReceiptSummary(val unseenCount: Int, val consentVersion: Int)

@Serializable
data class ConfirmReceiptLinesResult(
  val receipt: Receipt,
  val confirmed: Int,
  val skipped: List<ReceiptLine> = emptyList(),
)

/**
 * Výsledek dopárování zboží z účtenky (`rematchReceiptItem`, docs/reputace.md). [merged] =
 * sloučeno celé i s cenami ostatních; jinak se přesunuly jen vlastní ceny a sloučení čeká na
 * [votesRequired] souhlasných hlasů ([votes] včetně vlastního). [product] je cílové zboží.
 */
@Serializable
data class RematchReceiptItemResult(
  val product: Product,
  val merged: Boolean,
  val votes: Int,
  val votesRequired: Int,
)

/** Odpověď `POST /api/receipts`. */
@Serializable
data class ReceiptUploadResponse(val id: Long)

// --- "Moje příspěvky" (docs/datovy-model.md, "Uživatelská vrstva nad globálními daty") ---

/**
 * Kdy se vlastní záznam propaguje globálně — jeden typ pro všechny čtyři sekce výpisu
 * (docs/reputace.md, "Práh důvěry pro zveřejnění nového záznamu"). [state] je jedna z
 * PUBLIC/AWAITING_CONFIRMATIONS/HIDDEN_AFTER_FLAGS/PENDING_MERGE (appka zatím typy ze schématu
 * negeneruje, viz CLAUDE.md). [confirmationsReceived]/[confirmationsRequired] jsou null mimo
 * AWAITING_CONFIRMATIONS.
 */
@Serializable
data class PublicationStatus(
  val state: String,
  val confirmationsReceived: Int? = null,
  val confirmationsRequired: Int? = null,
  val verified: Boolean = false,
)

@Serializable
data class MyProductItem(
  val product: ProductSummary,
  val createdAt: String,
  val publication: PublicationStatus,
)

@Serializable
data class MyProductResult(
  val items: List<MyProductItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

@Serializable
data class MyStoreItem(
  val store: Store,
  val createdAt: String,
  val publication: PublicationStatus,
)

@Serializable
data class MyStoreResult(
  val items: List<MyStoreItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

/**
 * Vlastní zapsaná cena ve výpisu "Moje příspěvky" — na rozdíl od [MyPrice] (poslední zápis na
 * kombinaci produkt/obchod/druh ceny, pro kartu "Vaše cena" na detailu produktu) je tohle plný
 * seznam všech vlastních zápisů, se stavem zveřejnění zděděným od blokujícího katalogového
 * záznamu (zboží NEBO obchod, cokoli z obou brání zveřejnění).
 */
@Serializable
data class MyObservationItem(
  val product: ProductSummary,
  val store: Store,
  val priceKind: String,
  val priceAmount: Double,
  val unitPrice: Double? = null,
  val currency: String,
  val converted: ConvertedPrice? = null,
  val promoValidFrom: String? = null,
  val promoValidTo: String? = null,
  val observedAt: String,
  val createdAt: String,
  val publication: PublicationStatus,
)

@Serializable
data class MyObservationResult(
  val items: List<MyObservationItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

/**
 * Vlastní úprava cizího záznamu (core.product_user_edit / core.store_user_edit) — přesně
 * jeden z [product]/[store] je vyplněný, podle [recordType] (PRODUCT/STORE). Stav zveřejnění
 * je vždy PENDING_MERGE (konsolidační job zatím neběží).
 */
@Serializable
data class MyEditItem(
  val recordType: String,
  val product: ProductSummary? = null,
  val store: Store? = null,
  val updatedAt: String,
  val changedFields: List<String> = emptyList(),
  val publication: PublicationStatus,
)

@Serializable
data class MyEditResult(
  val items: List<MyEditItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

/** "Moje recenze" — na rozdíl od [ProductReview] i skryté moderací (autor vidí, že a proč zmizela). */
@Serializable
data class MyReviewItem(
  val product: ProductSummary,
  val stars: Int,
  val text: String,
  val createdAt: String,
  val updatedAt: String? = null,
  val hidden: Boolean = false,
)

@Serializable
data class MyReviewResult(
  val items: List<MyReviewItem> = emptyList(),
  val totalCount: Int = 0,
  val hasMore: Boolean = false,
)

// --- Obálky GraphQL odpovědí (per dotaz/mutaci) ---

@Serializable
data class ProductByCodeData(val productByCode: Product? = null)

@Serializable
data class ProductLookupByCodeData(val productLookupByCode: ProductLookupResult)

@Serializable
data class ProductData(val product: Product? = null)

@Serializable
data class NearbyStoresData(val nearbyStores: List<Store> = emptyList())

@Serializable
data class NearbyOsmStoresData(val nearbyOsmStores: OsmStoreCandidateResult)

@Serializable
data class OsmStoresAtAddressData(val osmStoresAtAddress: OsmStoreCandidateResult)

@Serializable
data class SubmitObservationsData(val submitObservations: List<PriceObservation>)

@Serializable
data class SearchProductsData(val searchProducts: ProductSearchResult)

@Serializable
data class SearchFacetsData(val searchFacets: SearchFacets)

@Serializable
data class PriceHistoryData(val priceHistory: PriceHistory)

@Serializable
data class RateProductData(val rateProduct: ProductQuality)

@Serializable
data class ProductReviewsData(val productReviews: ProductReviewResult)

@Serializable
data class SaveProductReviewTextData(val saveProductReviewText: MyProductReview)

@Serializable
data class DeleteProductReviewTextData(val deleteProductReviewText: MyProductReview)

@Serializable
data class MeData(val me: Viewer? = null)

@Serializable
data class UpdateProfileData(val updateProfile: Viewer)

@Serializable
data class DeleteAvatarData(val deleteAvatar: Viewer)

@Serializable
data class SearchStoresData(val searchStores: StoreSearchResult)

@Serializable
data class ProductSuggestionsData(val productSuggestions: List<ProductSummary> = emptyList())

@Serializable
data class CategoriesData(val categories: List<Category> = emptyList())

@Serializable
data class GeocodeAddressData(val geocodeAddress: GeocodeResult)

@Serializable
data class CompanyByIcoData(val companyByIco: CompanyInfo? = null)

@Serializable
data class CreateStoreData(val createStore: Store)

@Serializable
data class CreateProductData(val createProduct: Product)

@Serializable
data class CreateProductFromOffData(val createProductFromOff: Product)

@Serializable
data class UpdateProductData(val updateProduct: Product)

@Serializable
data class UpdateStoreData(val updateStore: Store)

@Serializable
data class StoreData(val store: Store? = null)

@Serializable
data class ReverseGeocodeData(val reverseGeocode: ReverseGeocodeResult)

@Serializable
data class UpdatePhotoData(val updatePhoto: Photo)

@Serializable
data class DeletePhotoData(val deletePhoto: Boolean)

@Serializable
data class FlagRecordData(val flagRecord: FlagResult)

@Serializable
data class FeedbackSettingsData(val feedbackSettings: FeedbackSettings)

@Serializable
data class FeedbackUnreadCountData(val feedbackUnreadCount: Int)

@Serializable
data class MyFeedbackThreadsData(val myFeedbackThreads: FeedbackThreadPage)

@Serializable
data class MyFeedbackThreadData(val myFeedbackThread: FeedbackThreadDetail)

@Serializable
data class CreateFeedbackThreadData(val createFeedbackThread: FeedbackThreadDetail)

@Serializable
data class ReplyFeedbackThreadData(val replyFeedbackThread: FeedbackThreadDetail)

@Serializable
data class DeleteFeedbackThreadData(val deleteFeedbackThread: Boolean)

@Serializable
data class SubmitFeedbackRatingData(val submitFeedbackRating: Boolean)

@Serializable
data class FxInfoData(val fxInfo: FxInfo)

@Serializable
data class CountriesData(val countries: List<CountryInfo> = emptyList())

@Serializable
data class ChainsData(val chains: List<RetailChain> = emptyList())

@Serializable
data class SetLocaleData(val setLocale: SetLocaleResult)

@Serializable
data class MyProductsData(val myProducts: MyProductResult)

@Serializable
data class MyStoresData(val myStores: MyStoreResult)

@Serializable
data class MyObservationsData(val myObservations: MyObservationResult)

@Serializable
data class MyEditsData(val myEdits: MyEditResult)

@Serializable
data class MyReviewsData(val myReviews: MyReviewResult)

@Serializable
data class MyReceiptsData(val myReceipts: ReceiptPage)

@Serializable
data class ReceiptData(val receipt: Receipt? = null)

@Serializable
data class ReceiptSummaryData(val receiptSummary: ReceiptSummary)

@Serializable
data class ReceiptLineSuggestionsData(val receiptLineSuggestions: List<ProductSummary> = emptyList())

@Serializable
data class UpdateReceiptHeaderData(val updateReceiptHeader: Receipt)

@Serializable
data class SetReceiptLoyaltyCardData(val setReceiptLoyaltyCard: Receipt)

@Serializable
data class MatchReceiptLineData(val matchReceiptLine: ReceiptLine)

@Serializable
data class IgnoreReceiptLineData(val ignoreReceiptLine: ReceiptLine)

@Serializable
data class UnmatchReceiptLineData(val unmatchReceiptLine: ReceiptLine)

@Serializable
data class ConfirmReceiptLinesData(val confirmReceiptLines: ConfirmReceiptLinesResult)

@Serializable
data class RematchReceiptItemData(val rematchReceiptItem: RematchReceiptItemResult)

@Serializable
data class MarkReceiptSeenData(val markReceiptSeen: Receipt)

@Serializable
data class DeleteReceiptData(val deleteReceipt: Boolean)

@Serializable
data class ProductNoticesData(val productNotices: ProductNoticeResult)

@Serializable
data class MyNoticeMatchesData(val myNoticeMatches: List<OwnNoticeMatch> = emptyList())

/**
 * `extensions.code`/`params` je strojový kontrakt chyby (docs/lokalizace.md), stejný jako
 * frontend `GraphQlAppError` — `message` je jen lokalizovaný fallback, appka ho ukáže, dokud
 * kód sama nezná (viz `ui/common/ErrorMessages.kt`, `toUiText()`). `classification` je Spring
 * for GraphQL `ErrorType` (`GraphQlExceptionHandler.errorTypeFor`) — appka ho čte jen jako
 * obecný signál "tenhle požadavek vyžadoval přihlášení a nemám ho" (`GraphQlClient.execute`,
 * `AuthRepository.recoverFromUnauthorized`), ne přes konkrétní `code`, protože vypršelý token
 * server od "nikdy nepřihlášen" nerozezná a mohl by vrátit kterýkoli z několika *_REQUIRES_LOGIN
 * kódů.
 */
@Serializable
data class GraphQlErrorExtensions(
  val code: String? = null,
  val params: List<JsonElement> = emptyList(),
  val classification: String? = null,
  // Jen u duplicit — id záznamu, se kterým se nový sráží (viz GraphQlAppException.existingId).
  // JsonElement schválně: server posílá číslo, ale klient s ním pracuje jako s id (String).
  val existingId: JsonElement? = null,
)

@Serializable
data class GraphQlError(val message: String, val extensions: GraphQlErrorExtensions? = null)

@Serializable
data class GraphQlRequest(val query: String, val variables: JsonObject)

@Serializable
data class GraphQlResponse<T>(val data: T? = null, val errors: List<GraphQlError>? = null)
