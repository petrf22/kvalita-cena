/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** Publikum, kterému lze zpřístupnit konkrétní pole profilu. */
export type Audience =
  | 'FRIENDS'
  | 'PUBLIC';

export type CatalogDataSource =
  | 'COMMUNITY'
  | 'OPEN_FOOD_FACTS';

/** Sortiment řetězce. */
export type ChainCategory =
  | 'DIY'
  | 'DRUGSTORE'
  | 'ELECTRONICS'
  | 'FASHION'
  | 'FURNITURE'
  | 'GENERAL_DISCOUNT'
  | 'GROCERY'
  | 'SPORT';

/** Formát prodejen. */
export type ChainFormat =
  | 'CONVENIENCE'
  | 'COOPERATIVE'
  | 'DISCOUNT'
  | 'FRANCHISE'
  | 'HYPERMARKET'
  | 'ONLINE'
  | 'ORGANIC'
  | 'SUPERMARKET'
  | 'WHOLESALE';

/** Stav na trhu — k výběru se nabízí jen ACTIVE, OWNERSHIP_CHANGE a CLOSING. */
export type ChainStatus =
  | 'ACTIVE'
  | 'CLOSING'
  | 'DEFUNCT'
  | 'OWNERSHIP_CHANGE'
  | 'PLANNED';

export type ChainType =
  | 'CHAIN'
  | 'FARM_SHOP'
  | 'INDEPENDENT'
  | 'MARKET'
  | 'ONLINE';

/** Odkud přišel request — odvozeno server-side z X-Client-Kind, nikdy z inputu. */
export type ClientKind =
  | 'ANDROID'
  | 'WEB';

export type Confidence =
  | 'HIGH'
  | 'LOW'
  | 'MEDIUM';

export type CreateFeedbackThreadInput = {
  body: string;
  subject: string;
  /** null = uživatel odškrtl „Přiložit technické údaje“. */
  techInfo?: FeedbackTechInfoInput | null | undefined;
  type: FeedbackThreadType;
};

export type CreateProductFromOffInput = {
  brandName?: string | null | undefined;
  categoryId?: string | null | undefined;
  code: string;
  isVariableWeight?: boolean | null | undefined;
  /**
   * Potvrzený název v jazyce nameLang. Když ho OFF v tom jazyce nemá, uloží se GLOBÁLNĚ
   * (doplnění díry, ne nesouhlas) — jinak jako osobní patch, viz docs/lokalizace.md.
   */
  name?: string | null | undefined;
  nameLang?: string | null | undefined;
  names?: Array<ProductNameInput> | null | undefined;
  netContentUom?: NetContentUom | null | undefined;
  netContentValue?: number | null | undefined;
  piecesInPack?: number | null | undefined;
  unitBase?: UnitBase | null | undefined;
};

export type CreateProductInput = {
  /** Volný text značky — pokud neexistuje, založí se nová core.brand. */
  brandName?: string | null | undefined;
  categoryId: string;
  /** Naskenovaný EAN — bez něj vzniká bezkódová druhová položka (isGeneric=true, status=DRAFT). */
  code?: string | null | undefined;
  isVariableWeight?: boolean | null | undefined;
  /** Primární název v jazyce nameLang. */
  name: string;
  /** Jazyk primárního názvu; prázdné = jazyk requestu. Server jazyk nikdy nehádá z textu. */
  nameLang?: string | null | undefined;
  /** Názvy v DALŠÍCH jazycích; duplicita s nameLang je chyba. */
  names?: Array<ProductNameInput> | null | undefined;
  netContentUom?: NetContentUom | null | undefined;
  netContentValue?: number | null | undefined;
  piecesInPack?: number | null | undefined;
  /** Povinné pro bezkódové zboží; server podle provozovny zvolí rozsah CHAIN nebo STORE. */
  storeId?: string | null | undefined;
  unitBase: UnitBase;
};

export type CreateStoreInput = {
  chainId?: string | null | undefined;
  city: string;
  /** Bez zadání server dosadí zemi vieweru, jinak app.i18n.default-country (CountryResolver, docs/lokalizace.md) — ŽÁDNÝ literální default tady, jinak by tahle větev nikdy nenaběhla. */
  country?: string | null | undefined;
  /**
   * OSM_DERIVED patří provozovně založené z potvrzeného kandidáta nearbyOsmStores — tedy když
   * z OpenStreetMap pochází i název a adresa, ne jen souřadnice. Vyžaduje neprázdný osmRef
   * a vynutí geoSource = OSM. Bez zadání OWN. Samotné geokódování adresy (geocodeAddress)
   * OSM_DERIVED NENÍ: odtamtud je jen bod, ne text (docs/datovy-model.md, pravidlo 1).
   */
  dataOrigin?: DataOrigin | null | undefined;
  geoSource?: GeoSource | null | undefined;
  /** 8 číslic, ověří se v ARES (companyByIco) — viz docs/soukromi.md. */
  ico?: string | null | undefined;
  /** Volitelné — bez souřadnic obchod nenajde nearbyStores, jen searchStores. */
  lat?: number | null | undefined;
  lon?: number | null | undefined;
  name: string;
  osmRef?: string | null | undefined;
  postalCode?: string | null | undefined;
  street?: string | null | undefined;
  /** Odkaz na stránku provozovny (u řetězce) — jako street/city jde přes core.store_user_edit. */
  url?: string | null | undefined;
};

/**
 * Původ dat záznamu kvůli ODbL (docs/datovy-model.md) — co není OWN, vypadává z „čistého"
 * exportu vlastních dat. Každá tabulka používá jen svou dvojici: zboží OWN/OFF_DERIVED,
 * provozovna OWN/OSM_DERIVED.
 */
export type DataOrigin =
  | 'OFF_DERIVED'
  | 'OSM_DERIVED'
  | 'OWN';

/**
 * Elektronická účtenka přečtená v zařízení. Jen údaje o prodejci a zboží: odběratel, číslo dokladu
 * ani objednávky sem nepatří.
 */
export type ElectronicReceiptInput = {
  /** Klíč idempotence odvozený z otisku souboru. */
  clientUploadId: string;
  /** Měna vytištěná na dokladu. */
  currency: string;
  lines: Array<ElectronicReceiptLineInput>;
  /** Doprava, zaokrouhlení a jiné částky v součtu, které nejsou zboží. */
  otherCharges?: number | null | undefined;
  purchasedAt?: string | null | undefined;
  storeCountry?: string | null | undefined;
  storeIco?: string | null | undefined;
  storeName?: string | null | undefined;
  /** Celkem z dokladu. Klient ho vynechá, když uživatel některou položku neodeslal. */
  totalAmount?: number | null | undefined;
};

export type ElectronicReceiptLineInput = {
  /** Označení z dokladu — podle něj se učí párování, proto bez váhy konkrétního kusu. */
  label: string;
  labelDisplay?: string | null | undefined;
  lineTotal: number;
  netContentUom?: NetContentUom | null | undefined;
  netContentValue?: number | null | undefined;
  quantity: number;
  quantityUnit: QuantityUnit;
  /** Cena za kus, u KG/L za kg/l — nikdy zaplacená částka. */
  unitPrice: number;
};

export type ExternalLinkKind =
  | 'E_NUMBERS'
  | 'OPEN_FOOD_FACTS';

/** Kdo zprávu napsal — správce vystupuje jen jako role, ne jako konkrétní účet. */
export type FeedbackAuthorKind =
  | 'ADMIN'
  | 'USER';

export type FeedbackRatingValue =
  | 'DOWN'
  | 'UP';

/** Technické údaje přiložené jen se souhlasem uživatele. platform doplní server z X-Client-Kind. */
export type FeedbackTechInfoInput = {
  appVersion?: string | null | undefined;
  locale?: string | null | undefined;
  os?: string | null | undefined;
};

/** Stav vlákna: NEW (správce ještě nečetl), READ, ANSWERED, RESOLVED, CLOSED (už se nepíše). */
export type FeedbackThreadStatus =
  | 'ANSWERED'
  | 'CLOSED'
  | 'NEW'
  | 'READ'
  | 'RESOLVED';

/** Typ vlákna zpětné vazby — jen k roztřídění. */
export type FeedbackThreadType =
  | 'BUG'
  | 'IDEA'
  | 'PRAISE'
  | 'QUESTION';

/** Výsledek moderátorského přezkumu nahlášeného záznamu (docs/reputace.md, 'Moderace'). */
export type FlagResolution =
  /** Nahlášení bylo neopodstatněné — hidden_at cíle se vrátí na NULL. */
  | 'DISMISSED'
  /** Nahlášení bylo oprávněné — cíl zůstává (nebo se nově nastaví) skrytý. */
  | 'UPHELD';

export type GeoSource =
  /** Souřadnice zadal/potvrdil uživatel (ručně, nebo výběrem geokódovaného kandidáta). */
  | 'COMMUNITY'
  /** Souřadnice převzaté z OpenStreetMap Nominatim — jen lat/lon a osm_ref, nic dalšího z OSM. */
  | 'OSM';

export type LeafletBboxInput = {
  h: number;
  w: number;
  x: number;
  y: number;
};

export type LeafletFetchKind =
  /** Stálá URL aktuálního letáku. */
  | 'DIRECT_PDF'
  /** Stránka s odkazy na letáky, odkazy podle linkPattern. */
  | 'INDEX_PAGE';

export type LeafletHeaderInput = {
  chainId?: string | null | undefined;
  title?: string | null | undefined;
  validFrom?: string | null | undefined;
  validTo?: string | null | undefined;
};

/** Gramáž VŽDY jako dvojice netContentValue/netContentUom (G/KG/ML/L). */
export type LeafletItemInput = {
  bbox?: LeafletBboxInput | null | undefined;
  brand?: string | null | undefined;
  categoryId?: string | null | undefined;
  createProduct?: boolean | null | undefined;
  multibuyQty?: number | null | undefined;
  multibuyTotal?: number | null | undefined;
  name?: string | null | undefined;
  netContentUom?: NetContentUom | null | undefined;
  netContentValue?: number | null | undefined;
  pageNo?: number | null | undefined;
  priceAmount?: number | null | undefined;
  priceKind?: PriceKind | null | undefined;
  productId?: string | null | undefined;
  /** Povinné u váhového zboží (variableWeight): PER_KG, nebo PER_L. */
  quantityBasis?: QuantityBasis | null | undefined;
  regularPrice?: number | null | undefined;
  validFrom?: string | null | undefined;
  validTo?: string | null | undefined;
  variableWeight?: boolean | null | undefined;
};

export type LeafletItemStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'SKIPPED';

export type LeafletSourceInput = {
  allowedHosts?: Array<string> | null | undefined;
  chainId: string;
  checkIntervalHours: number;
  enabled: boolean;
  fetchKind: LeafletFetchKind;
  linkPattern?: string | null | undefined;
  name: string;
  termsNote?: string | null | undefined;
  url: string;
};

export type LeafletStatus =
  | 'APPROVED'
  | 'FAILED'
  | 'PROCESSING'
  | 'QUEUED'
  | 'RECOGNIZED'
  | 'REJECTED';

export type NetContentUom =
  | 'G'
  | 'KG'
  | 'L'
  | 'ML'
  | 'PCS';

export type NoticeInput = {
  body: string;
  /** Bez id založí nové upozornění (DRAFT, původ MODERATOR). */
  id?: string | null | undefined;
  kind: NoticeKind;
  links: Array<NoticeLinkInput>;
  moderatorNote?: string | null | undefined;
  severity: NoticeSeverity;
  sourceName?: string | null | undefined;
  sourcePublishedAt?: string | null | undefined;
  sourceUrl?: string | null | undefined;
  title: string;
  /** Překlady shrnutí; bez hodnoty se nemění, prázdný seznam je smaže. */
  translations?: Array<NoticeTranslationInput> | null | undefined;
  /** Bez hodnoty zůstane dosavadní začátek platnosti, u nového dnešek. */
  validFrom?: string | null | undefined;
  validUntil?: string | null | undefined;
};

/** Druh upozornění ke zboží (docs/upozorneni.md, „Druhy a sentiment“). */
export type NoticeKind =
  /** Nález SZPI/SVS/ČOI. */
  | 'AUTHORITY_FINDING'
  /** Ocenění kvality (Klasa, Regionální potravina). */
  | 'AWARD'
  /** Stažení z prodeje, výzva k vrácení. */
  | 'RECALL'
  /** Propadlo ve srovnávacím testu. */
  | 'TEST_NEGATIVE'
  /** Vítěz nebo dobrý výsledek srovnávacího testu. */
  | 'TEST_POSITIVE';

export type NoticeLinkInput = {
  chainId?: string | null | undefined;
  /** false = vazba zůstane jen návrhem (fronta navržených vazeb), veřejně se neukáže. */
  confirmed: boolean;
  lotText?: string | null | undefined;
  productId?: string | null | undefined;
};

export type NoticeLinkStatus =
  | 'CONFIRMED'
  | 'SUGGESTED';

/** Jak vznikla vazba nálezu na zboží — automaticky potvrzená smí být jen EAN_EXACT. */
export type NoticeMatchMethod =
  /** Shoda značky a modelu — jen návrh. */
  | 'BRAND_MODEL'
  /** Přesná shoda EAN, který výslovně uvádí zdroj. */
  | 'EAN_EXACT'
  /** Podobnost názvu (pg_trgm) — jen návrh. */
  | 'FUZZY'
  /** Přidal moderátor. */
  | 'MANUAL';

export type NoticeOrigin =
  | 'AGENT'
  | 'MODERATOR';

export type NoticeSentiment =
  | 'NEGATIVE'
  | 'POSITIVE';

/** HIGH = nejíst/nepoužívat, vrátit — jen u RECALL. */
export type NoticeSeverity =
  | 'HIGH'
  | 'INFO';

export type NoticeStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type NoticeTranslationInput = {
  body: string;
  lang: string;
  title: string;
};

/** Jeden řádek formuláře: druh ceny + částka. MULTIBUY má místo priceAmount dvojici qty/total. */
export type ObservationPriceInput = {
  /** Povinné pro MULTIBUY (např. „3 za 50“). */
  multibuyQty?: number | null | undefined;
  multibuyTotal?: number | null | undefined;
  /** Povinná pro všechny druhy kromě MULTIBUY, kde se cena odvodí z multibuyTotal. */
  priceAmount?: number | null | undefined;
  priceKind?: PriceKind;
  /**
   * Platnost akce — smí se vyplnit jen u PROMO (jinak OBSERVATION_PROMO_VALIDITY_NOT_ALLOWED).
   * Obě pole nepovinná. Nesmí být v budoucnu — zapisuje se cena, kterou uživatel VIDĚL v regále,
   * ne cena z letáku, která ještě nezačala platit (jinak OBSERVATION_PROMO_VALID_FROM_IN_FUTURE).
   */
  promoValidFrom?: string | null | undefined;
  /** Platnost akce — do kdy platí. Musí být >= promoValidFrom, jinak OBSERVATION_PROMO_VALIDITY_RANGE_INVALID. */
  promoValidTo?: string | null | undefined;
};

export type ObservationStatus =
  | 'ACTIVE'
  | 'DISPUTED'
  | 'PENDING'
  | 'REJECTED';

/** Proč je nabídka z OpenStreetMap prázdná. */
export type OsmLookupStatus =
  /** Dotaz proběhl. Prázdné candidates znamenají, že v okolí opravdu nic není. */
  | 'OK'
  /** Služba OpenStreetMap (Overpass/Nominatim) je nedostupná, pomalá, nebo vypnutá konfigurací — nevíme nic. */
  | 'UNAVAILABLE';

/**
 * Druh fotky (core.media.photo_kind) — nezávislá osa od RecordType (ten říká čí je fotka, tohle
 * co na ní je). ITEM, ne PRODUCT — RecordType.PRODUCT už znamená totéž na jiné ose. Posílá se při
 * uploadu jako parametr kind REST endpointu POST /api/media/{recordType}/{recordId}.
 */
export type PhotoKind =
  /** Fotka samotného zboží/obalu. */
  | 'ITEM'
  /** Fotka etikety — zamýšlený budoucí vstup pro čtení složení/textu z etikety (docs/ai.md). */
  | 'LABEL'
  /** Cokoli jiného, včetně fotek provozoven a avatarů (druh nerozlišují, zůstávají na OTHER). */
  | 'OTHER';

export type PriceKind =
  | 'CLEARANCE'
  | 'CLUB_CARD'
  | 'MULTIBUY'
  | 'PROMO'
  | 'REGULAR';

/**
 * Jak zboží vzniklo. RECEIPT = „zboží z účtenky": druhová položka ze zveřejněného nespárovaného
 * řádku účtenky, bez ověřených náležitostí — klient ji kreslí jinak a nabídne dopárování.
 */
export type ProductCreatedVia =
  /** Založil agent upozornění z úředního nálezu s EAN (docs/upozorneni.md). */
  | 'AGENT'
  /** Založil moderátor schválením akčního letáku (docs/letaky.md). */
  | 'LEAFLET'
  | 'RECEIPT'
  | 'USER';

/** Odkud je předvyplněná hodnota formuláře nového zboží — klient u AI ukáže, že jde o návrh. */
export type ProductDefaultSource =
  /** Návrh lokálního modelu — jen předvyplnění, uživatel ho má zkontrolovat. */
  | 'AI'
  /** Shoda nejpodobnějšího zboží v katalogu. */
  | 'CATALOG'
  /** Přímo z řádku účtenky — váhové zboží, gramáž vytištěná v označení. */
  | 'RECEIPT';

export type ProductLookupStatus =
  | 'EXISTING'
  | 'NOT_FOUND'
  | 'OFF_CANDIDATE'
  | 'OFF_UNAVAILABLE';

/** Název zboží v jednom jazyce. Ve vstupech jde vždy o DALŠÍ jazyky vedle dvojice name/nameLang. */
export type ProductNameInput = {
  lang: string;
  name: string;
};

export type ProductScope =
  | 'CHAIN'
  | 'GLOBAL'
  | 'LEGACY_GLOBAL'
  | 'STORE';

export type ProductSort =
  | 'LAST_REPORTED'
  | 'NAME'
  | 'PRICE_ASC'
  /** 5 = nejlepší, tedy sestupně. */
  | 'QUALITY'
  /** Výchozí — nejvíc potvrzené zboží nahoře (součet agg.price_current.n_obs). */
  | 'REPORT_COUNT';

export type ProductStatus =
  | 'ACTIVE'
  | 'DRAFT'
  | 'MERGED'
  | 'REJECTED';

/** Pole profilu, pro které lze zvlášť zapnout viditelnost vůči Audience. */
export type ProfileField =
  | 'AVATAR'
  | 'CONTACT_EMAIL'
  | 'DISPLAY_NAME'
  | 'FIRST_NAME'
  | 'LAST_NAME'
  | 'PHONE';

export type ProfileFieldAudienceInput = {
  audience: Audience;
  field: ProfileField;
};

/**
 * Viditelnost profilu (auth.user_profile.visibility) — výchozí ANONYMOUS, aby si lidé ze
 * setrvačnosti nedávali skutečné jméno (docs/soukromi.md). U PUBLIC/FRIENDS teprve rozhoduje
 * Profile.visibleFields, KTERÁ pole se komu zobrazí.
 */
export type ProfileVisibility =
  | 'ANONYMOUS'
  | 'FRIENDS'
  | 'PUBLIC';

/**
 * Kdy se vlastní záznam propaguje globálně (docs/datovy-model.md, "Uživatelská vrstva nad
 * globálními daty"; prahy v docs/reputace.md) — jeden zdroj pravdy pro "Moje příspěvky", ať
 * klient neumí zobrazit protichůdný text na dvou různých obrazovkách.
 */
export type PublicationState =
  /** DRAFT zboží / PENDING obchod — v hledání zatím vidí jen autor, dokud ho nepotvrdí jiní přispěvatelé. */
  | 'AWAITING_CONFIRMATIONS'
  /** hidden_at != null po nahlášení (core.record_flag) — čeká na přezkum, vidí ho dál jen autor. */
  | 'HIDDEN_AFTER_FLAGS'
  /** Sloučeno do jiného záznamu (status MERGED) — data žijí u cíle, product(id) vrací rovnou cíl. Starší klient ho ukáže jako PUBLIC. */
  | 'MERGED'
  /** Patch v core.product_user_edit/core.store_user_edit — konsolidační job zatím neběží, vidí ho jen autor. */
  | 'PENDING_MERGE'
  /** Vidí každý (status ACTIVE). */
  | 'PUBLIC';

export type QuantityBasis =
  | 'PACKAGE'
  | 'PER_KG'
  | 'PER_L'
  | 'PER_PIECE';

export type QuantityUnit =
  | 'KG'
  | 'L'
  | 'PCS';

export type ReceiptLineStatus =
  | 'IGNORED'
  /** Potvrzeno uživatelem (observationId je vyplněné, pokud cena nebyla přeskočena). */
  | 'MATCHED'
  /** Zboží našel server přes kód nebo známé označení — předem zaškrtnuté, cena ještě nezapsaná. */
  | 'SUGGESTED'
  | 'UNMATCHED';

/** Skupina seznamu vlastních účtenek (myReceipts). Skupiny se nepřekrývají a dohromady dávají ALL. */
export type ReceiptListFilter =
  | 'ALL'
  /** Zpracovaná a spárovaná (PROCESSED + DONE). */
  | 'DONE'
  /** Stroj skončil bez řádků (NOT_A_RECEIPT, UNREADABLE, FAILED) — nafotit znovu nebo smazat. */
  | 'FAILED'
  /** Ve frontě nebo ji právě čte stroj (QUEUED, PROCESSING). */
  | 'PROCESSING'
  /** Zpracovaná, ale párování není hotové (processingStatus PROCESSED, reviewStatus ≠ DONE) — čeká na uživatele. */
  | 'TO_REVIEW';

export type ReceiptMatchSource =
  | 'CODE'
  /** Jednoznačná podobnost názvu — jen odhad, klient ho ukáže označený a nezaškrtne předem. */
  | 'FUZZY'
  | 'LABEL'
  | 'NEW_PRODUCT'
  /**
   * EAN z řádku zná jen Open Food Facts — návrh BEZ zboží (product je null, náhled je v
   * offCandidate). Zboží se založí až potvrzením řádku. Deterministické jako CODE, předem zaškrtnuté.
   */
  | 'OFF'
  /** Zveřejněno bez spárování — cena je zapsaná na „zboží z účtenky“ (Product.createdVia RECEIPT). */
  | 'RECEIPT_ITEM'
  | 'USER';

/** Kdo účtenku přečetl. */
export type ReceiptOrigin =
  /** Elektronická, přečetl ji klient — obrázky nemá a nikdy neměla. */
  | 'ELECTRONIC'
  /** Nafocená, čte ji stroj provozovatele. */
  | 'PHOTO';

/** Stav strojového zpracování účtenky (worker, docs/ai.md). */
export type ReceiptProcessingStatus =
  | 'FAILED'
  /** Obrázek účtenka není. */
  | 'NOT_A_RECEIPT'
  | 'PROCESSED'
  | 'PROCESSING'
  | 'QUEUED'
  /** Účtenka, ale nečitelná — nafotit znovu. */
  | 'UNREADABLE';

/** Kam došel uživatel s párováním. */
export type ReceiptReviewStatus =
  | 'DONE'
  | 'IN_PROGRESS'
  | 'PENDING';

/** Kontrolní součet workeru: součet položek proti vytištěnému „Celkem“. */
export type ReceiptSumStatus =
  | 'MATCH'
  | 'MISMATCH'
  /** Celkem se nenašlo, nebo účtenku zpracovala starší verze. */
  | 'UNKNOWN';

export type RecordType =
  /** Nahlašovaný typ pro flagRecord — core.media samo nese jen PRODUCT/STORE (čí je fotka). */
  | 'PHOTO'
  | 'PRODUCT'
  /** Nahlašovaný typ pro TEXT recenze (core.product_review.text), ne pro hodnocení samotné ani autora. */
  | 'REVIEW'
  | 'STORE';

export type RetailChainInput = {
  aliases?: Array<string> | null | undefined;
  category?: ChainCategory | null | undefined;
  format?: ChainFormat | null | undefined;
  name: string;
  note?: string | null | undefined;
  owner?: string | null | undefined;
  sourceUrl?: string | null | undefined;
  status: ChainStatus;
  storeCount?: number | null | undefined;
  storeCountAsOf?: string | null | undefined;
  storeCountQualifier?: StoreCountQualifier | null | undefined;
  verified?: boolean | null | undefined;
};

/** Přesnost počtu prodejen: ze zdroje, alespoň, přibližně. */
export type StoreCountQualifier =
  | 'APPROX'
  | 'EXACT'
  | 'MIN';

/**
 * Hlavička dávky: co, kde a kdy. Tyhle údaje jsou z podstaty společné všem cenám z jednoho
 * regálu — kdyby byly per řádek, šlo by poslat REGULAR v CZK a CLUB_CARD v EUR pro tutéž
 * cenovku (docs/lokalizace.md, "Multi-měna") nebo dva různé produkty v jedné "dávce", u které
 * by pak nedávalo smysl, co se má přepočítat (jedna položka agg.recompute_queue).
 */
export type SubmitObservationsInput = {
  /**
   * Náhodné UUID tohoto odeslání (ne zařízení ani uživatele), vygenerované klientem před prvním
   * pokusem. Při opakování téže dávky (ztracená odpověď, offline fronta) ho klient pošle znovu
   * a server místo nového zápisu vrátí už zapsané řádky. Bez něj se každé odeslání zapisuje.
   */
  clientSubmissionId?: string | null | undefined;
  /**
   * ISO-4217 kód měny — chybí-li, dosadí se podle země obchodu (docs/lokalizace.md). Volitelný
   * jen kvůli příhraničním prodejnám, které občas cení v jiné měně, než je země provozovny;
   * server hodnotu validuje proti podporovaným měnám, neplatnou tiše ignoruje a dosadí zemi obchodu.
   */
  currency?: string | null | undefined;
  /** Kdy uživatel cenu viděl — chybí-li, použije se teď (docs/datovy-model.md, observed_at ≠ created_at). */
  observedAt?: string | null | undefined;
  /**
   * 1–5 cen z jednoho regálu. Druh ceny se v seznamu NESMÍ opakovat (nejvýš jedna cena každého
   * druhu na uživatele/produkt/obchod/den) — duplicita shodí celou dávku
   * s OBSERVATION_DUPLICATE_PRICE_KIND.
   */
  prices: Array<ObservationPriceInput>;
  /** Varianta názvu použitá k nalezení lokální položky; učí se jen spolu s úspěšným zápisem ceny. */
  productAlias?: string | null | undefined;
  productId: string;
  quantityBasis?: QuantityBasis | null | undefined;
  storeId: string;
};

export type UnitBase =
  | 'COUNT'
  | 'MASS'
  | 'VOLUME';

export type UpdateProductInput = {
  brandName?: string | null | undefined;
  categoryId?: string | null | undefined;
  /** True smaže značku (vrátí zboží na 'bez značky') — jinak se posílá brandName. */
  clearBrand?: boolean | null | undefined;
  /**
   * True smaže gramáž/objem (zboží se vrátí na net_content_base = 1). Nutné proto, že netContentValue
   * = null znamená "nezměněno", ne "smazat" — bez tohohle příznaku by přepnutí balení na kusové zboží
   * ponechalo starou gramáž a server by ji u COUNT spočítal jako počet kusů (250 g → 250 ks).
   */
  clearNetContent?: boolean | null | undefined;
  clearPiecesInPack?: boolean | null | undefined;
  isVariableWeight?: boolean | null | undefined;
  /** Název v jazyce nameLang (prázdné nameLang = jazyk requestu). */
  name?: string | null | undefined;
  nameLang?: string | null | undefined;
  /** Názvy v dalších jazycích. Doplnit chybějící jde libovolně mnoho, přepsat existující jen jeden. */
  names?: Array<ProductNameInput> | null | undefined;
  netContentUom?: NetContentUom | null | undefined;
  netContentValue?: number | null | undefined;
  piecesInPack?: number | null | undefined;
  unitBase?: UnitBase | null | undefined;
};

/**
 * Patch nad auth.user_profile (+ app_user.display_name) — null u pole znamená "nezměněno",
 * clearX = true maže hodnotu (stejný vzor jako UpdateStoreInput/UpdateProductInput).
 */
export type UpdateProfileInput = {
  clearContactEmail?: boolean | null | undefined;
  clearDisplayName?: boolean | null | undefined;
  clearFirstName?: boolean | null | undefined;
  clearLastName?: boolean | null | undefined;
  clearPhone?: boolean | null | undefined;
  contactEmail?: string | null | undefined;
  displayName?: string | null | undefined;
  firstName?: string | null | undefined;
  lastName?: string | null | undefined;
  phone?: string | null | undefined;
  visibility?: ProfileVisibility | null | undefined;
  /** null nechá matici beze změny, JAKÝKOLI seznam (i prázdný) ji celou nahradí. */
  visibleFields?: Array<ProfileFieldAudienceInput> | null | undefined;
};

export type UpdateStoreInput = {
  chainId?: string | null | undefined;
  city?: string | null | undefined;
  clearChain?: boolean | null | undefined;
  clearIco?: boolean | null | undefined;
  clearPostalCode?: boolean | null | undefined;
  clearStreet?: boolean | null | undefined;
  clearUrl?: boolean | null | undefined;
  country?: string | null | undefined;
  geoSource?: GeoSource | null | undefined;
  /** 8 číslic, ověří se kontrolním součtem — viz docs/soukromi.md. */
  ico?: string | null | undefined;
  lat?: number | null | undefined;
  lon?: number | null | undefined;
  name?: string | null | undefined;
  osmRef?: string | null | undefined;
  postalCode?: string | null | undefined;
  street?: string | null | undefined;
  /** Odkaz na stránku provozovny (u řetězce) — jako street/city jde přes core.store_user_edit. */
  url?: string | null | undefined;
};

export type AdminChainFieldsFragment = { id: string, externalId: string | null, name: string, country: string, category: ChainCategory | null, format: ChainFormat | null, owner: string | null, status: ChainStatus, storeCount: number | null, storeCountQualifier: StoreCountQualifier | null, storeCountAsOf: string | null, aliases: Array<string>, note: string | null, verified: boolean, sourceUrl: string | null, hidden: boolean, lockedFields: Array<string>, version: number };

export type AdminChainsQueryVariables = Exact<{
  query?: string | null | undefined;
  country?: string | null | undefined;
  status?: ChainStatus | null | undefined;
  hidden?: boolean | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type AdminChainsQuery = { adminChains: { total: number, items: Array<{ id: string, externalId: string | null, name: string, country: string, category: ChainCategory | null, format: ChainFormat | null, owner: string | null, status: ChainStatus, storeCount: number | null, storeCountQualifier: StoreCountQualifier | null, storeCountAsOf: string | null, aliases: Array<string>, note: string | null, verified: boolean, sourceUrl: string | null, hidden: boolean, lockedFields: Array<string>, version: number }> } };

export type CreateChainMutationVariables = Exact<{
  country: string;
  input: RetailChainInput;
}>;


export type CreateChainMutation = { createChain: { id: string, externalId: string | null, name: string, country: string, category: ChainCategory | null, format: ChainFormat | null, owner: string | null, status: ChainStatus, storeCount: number | null, storeCountQualifier: StoreCountQualifier | null, storeCountAsOf: string | null, aliases: Array<string>, note: string | null, verified: boolean, sourceUrl: string | null, hidden: boolean, lockedFields: Array<string>, version: number } };

export type UpdateChainMutationVariables = Exact<{
  id: string;
  version: number;
  input: RetailChainInput;
}>;


export type UpdateChainMutation = { updateChain: { id: string, externalId: string | null, name: string, country: string, category: ChainCategory | null, format: ChainFormat | null, owner: string | null, status: ChainStatus, storeCount: number | null, storeCountQualifier: StoreCountQualifier | null, storeCountAsOf: string | null, aliases: Array<string>, note: string | null, verified: boolean, sourceUrl: string | null, hidden: boolean, lockedFields: Array<string>, version: number } };

export type SetChainHiddenMutationVariables = Exact<{
  id: string;
  hidden: boolean;
}>;


export type SetChainHiddenMutation = { setChainHidden: { id: string, externalId: string | null, name: string, country: string, category: ChainCategory | null, format: ChainFormat | null, owner: string | null, status: ChainStatus, storeCount: number | null, storeCountQualifier: StoreCountQualifier | null, storeCountAsOf: string | null, aliases: Array<string>, note: string | null, verified: boolean, sourceUrl: string | null, hidden: boolean, lockedFields: Array<string>, version: number } };

export type AdminFeedbackThreadFieldsFragment = { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null };

export type AdminFeedbackThreadsQueryVariables = Exact<{
  type?: FeedbackThreadType | null | undefined;
  status?: FeedbackThreadStatus | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type AdminFeedbackThreadsQuery = { adminFeedbackThreads: { totalCount: number, hasMore: boolean, unreadTotal: number, items: Array<{ id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, unreadCount: number }> } };

export type AdminFeedbackUnreadCountQueryVariables = Exact<{ [key: string]: never; }>;


export type AdminFeedbackUnreadCountQuery = { adminFeedbackUnreadCount: number };

export type AdminFeedbackThreadQueryVariables = Exact<{
  id: string;
}>;


export type AdminFeedbackThreadQuery = { adminFeedbackThread: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type FeedbackRatingsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type FeedbackRatingsQuery = { feedbackRatings: { totalCount: number, hasMore: boolean, upCount: number, downCount: number, items: Array<{ id: string, value: FeedbackRatingValue, comment: string | null, clientKind: ClientKind, appVersion: string | null, createdAt: string }> } };

export type AdminReplyFeedbackMutationVariables = Exact<{
  id: string;
  body: string;
}>;


export type AdminReplyFeedbackMutation = { adminReplyFeedback: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type AdminAddFeedbackNoteMutationVariables = Exact<{
  id: string;
  body: string;
}>;


export type AdminAddFeedbackNoteMutation = { adminAddFeedbackNote: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type SetFeedbackThreadStatusMutationVariables = Exact<{
  id: string;
  status: FeedbackThreadStatus;
}>;


export type SetFeedbackThreadStatusMutation = { setFeedbackThreadStatus: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type SetFeedbackMessageHiddenMutationVariables = Exact<{
  id: string;
  hidden: boolean;
}>;


export type SetFeedbackMessageHiddenMutation = { setFeedbackMessageHidden: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type BlockFeedbackUserMutationVariables = Exact<{
  threadId: string;
  reason: string;
  until?: string | null | undefined;
}>;


export type BlockFeedbackUserMutation = { blockFeedbackUser: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type UnblockFeedbackUserMutationVariables = Exact<{
  threadId: string;
}>;


export type UnblockFeedbackUserMutation = { unblockFeedbackUser: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, authorPseudonym: string, createdAt: string, lastActivityAt: string, closedAt: string | null, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string, internal: boolean, hidden: boolean }>, authorBlock: { reason: string, until: string | null, createdAt: string } | null } };

export type AdminFeedbackBlocksQueryVariables = Exact<{ [key: string]: never; }>;


export type AdminFeedbackBlocksQuery = { adminFeedbackBlocks: Array<{ id: string, authorPseudonym: string, reason: string, until: string | null, createdAt: string }> };

export type RemoveFeedbackBlockMutationVariables = Exact<{
  id: string;
}>;


export type RemoveFeedbackBlockMutation = { removeFeedbackBlock: boolean };

export type CountriesQueryVariables = Exact<{ [key: string]: never; }>;


export type CountriesQuery = { countries: Array<{ code: string, currency: string, defaultLocale: string | null }> };

export type FeedbackThreadDetailFieldsFragment = { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, createdAt: string, lastActivityAt: string, canReply: boolean, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string }> };

export type FeedbackUnreadCountQueryVariables = Exact<{ [key: string]: never; }>;


export type FeedbackUnreadCountQuery = { feedbackUnreadCount: number };

export type FeedbackSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type FeedbackSettingsQuery = { feedbackSettings: { githubIssuesUrl: string | null, minSubjectLength: number, maxSubjectLength: number, maxBodyLength: number, maxRatingCommentLength: number, promptAfterUses: number, promptAfterDays: number, promptSnoozeDays: number, promptMaxDismissals: number } };

export type MyFeedbackThreadsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyFeedbackThreadsQuery = { myFeedbackThreads: { totalCount: number, hasMore: boolean, unreadCount: number, canWrite: boolean, items: Array<{ id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, createdAt: string, lastActivityAt: string, unreadCount: number }> } };

export type MyFeedbackThreadQueryVariables = Exact<{
  id: string;
}>;


export type MyFeedbackThreadQuery = { myFeedbackThread: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, createdAt: string, lastActivityAt: string, canReply: boolean, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string }> } };

export type CreateFeedbackThreadMutationVariables = Exact<{
  input: CreateFeedbackThreadInput;
}>;


export type CreateFeedbackThreadMutation = { createFeedbackThread: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, createdAt: string, lastActivityAt: string, canReply: boolean, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string }> } };

export type ReplyFeedbackThreadMutationVariables = Exact<{
  id: string;
  body: string;
}>;


export type ReplyFeedbackThreadMutation = { replyFeedbackThread: { id: string, type: FeedbackThreadType, subject: string, status: FeedbackThreadStatus, createdAt: string, lastActivityAt: string, canReply: boolean, techInfo: { appVersion: string | null, platform: string | null, os: string | null, locale: string | null } | null, messages: Array<{ id: string, authorKind: FeedbackAuthorKind, body: string, createdAt: string }> } };

export type DeleteFeedbackThreadMutationVariables = Exact<{
  id: string;
}>;


export type DeleteFeedbackThreadMutation = { deleteFeedbackThread: boolean };

export type SubmitFeedbackRatingMutationVariables = Exact<{
  value: FeedbackRatingValue;
  comment?: string | null | undefined;
  appVersion?: string | null | undefined;
}>;


export type SubmitFeedbackRatingMutation = { submitFeedbackRating: boolean };

export type FxInfoQueryVariables = Exact<{ [key: string]: never; }>;


export type FxInfoQuery = { fxInfo: { displayCurrencies: Array<string>, latestRateDate: string | null, attribution: string } };

export type StoreFieldsFragment = { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null };

export type PhotoFieldsFragment = { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null };

export type ProfileFieldsFragment = { firstName: string | null, lastName: string | null, phone: string | null, contactEmail: string | null, loginEmail: string, visibility: ProfileVisibility, visibleFields: Array<{ field: ProfileField, audience: Audience }>, avatar: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } | null };

export type StoreDetailFieldsFragment = { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, chain: { id: string, name: string, chainType: ChainType, country: string } | null };

export type ConvertedPriceFieldsFragment = { amount: number, currency: string, rateDate: string };

export type PriceCurrentFieldsFragment = { priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null };

export type ProductNoticeFieldsFragment = { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> };

export type ProductFieldsFragment = { id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> };

export type PriceAnnouncementFieldsFragment = { id: string, priceAmount: number, currency: string, priceKind: PriceKind, quantityBasis: QuantityBasis, multibuyQty: number | null, multibuyTotal: number | null, regularPrice: number | null, unitPrice: number | null, validFrom: string, validTo: string, chain: { id: string, name: string, country: string }, converted: { amount: number, currency: string, rateDate: string } | null };

export type ProductDetailFieldsFragment = { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> };

export type ProductSummaryFieldsFragment = { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null };

export type PublicationStatusFieldsFragment = { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean };

export type ProductReviewFieldsFragment = { id: string, stars: number, text: string, authorPublicUid: string, authorName: string, createdAt: string, updatedAt: string | null, mine: boolean };

export type SearchItemFieldsFragment = { observationCount: number, bestPrice: number | null, bestUnitPrice: number | null, currency: string | null, bestPriceObservations: number | null, lastObservedAt: string | null, qualityAverage: number | null, qualityCount: number, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }, converted: { amount: number, currency: string, rateDate: string } | null, convertedUnit: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null };

export type ModerationNoticeFieldsFragment = { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> };

export type LeafletSummaryFieldsFragment = { id: string, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, pageCount: number, itemCount: number, pendingCount: number, approvedCount: number, sourceName: string | null, originalName: string | null, createdAt: string, lastError: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null };

export type LeafletItemFieldsFragment = { id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null };

export type LeafletDetailFieldsFragment = { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> };

export type ModerationLeafletsQueryVariables = Exact<{
  status?: LeafletStatus | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type ModerationLeafletsQuery = { moderationLeaflets: { totalCount: number, items: Array<{ id: string, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, pageCount: number, itemCount: number, pendingCount: number, approvedCount: number, sourceName: string | null, originalName: string | null, createdAt: string, lastError: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null }> } };

export type ModerationLeafletQueryVariables = Exact<{
  id: string;
}>;


export type ModerationLeafletQuery = { moderationLeaflet: { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> } };

export type LeafletSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type LeafletSettingsQuery = { leafletSettings: { bulkApproveMinConfidence: number, maxFileMb: number } };

export type UpdateLeafletHeaderMutationVariables = Exact<{
  id: string;
  input: LeafletHeaderInput;
}>;


export type UpdateLeafletHeaderMutation = { updateLeafletHeader: { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> } };

export type UpdateLeafletItemMutationVariables = Exact<{
  id: string;
  input: LeafletItemInput;
}>;


export type UpdateLeafletItemMutation = { updateLeafletItem: { id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null } };

export type AddLeafletItemMutationVariables = Exact<{
  leafletId: string;
  input: LeafletItemInput;
}>;


export type AddLeafletItemMutation = { addLeafletItem: { id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null } };

export type SetLeafletItemsStatusMutationVariables = Exact<{
  ids: Array<string> | string;
  status: LeafletItemStatus;
}>;


export type SetLeafletItemsStatusMutation = { setLeafletItemsStatus: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> };

export type ApproveLeafletMutationVariables = Exact<{
  id: string;
}>;


export type ApproveLeafletMutation = { approveLeaflet: { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> } };

export type RejectLeafletMutationVariables = Exact<{
  id: string;
  reason: string;
}>;


export type RejectLeafletMutation = { rejectLeaflet: { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> } };

export type RequeueLeafletMutationVariables = Exact<{
  id: string;
}>;


export type RequeueLeafletMutation = { requeueLeaflet: { id: string, country: string | null, title: string | null, validFrom: string | null, validTo: string | null, status: LeafletStatus, currency: string, sourceName: string | null, originalName: string | null, originalUrl: string | null, createdAt: string, processedAt: string | null, rejectReason: string | null, lastError: string | null, attempts: number, chain: { id: string, name: string, chainType: ChainType, country: string } | null, pages: Array<{ pageNo: number, width: number, height: number, url: string | null }>, items: Array<{ id: string, pageNo: number, seq: number, rawText: string | null, name: string | null, brand: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, variableWeight: boolean, quantityBasis: QuantityBasis | null, priceAmount: number | null, regularPrice: number | null, priceKind: PriceKind, multibuyQty: number | null, multibuyTotal: number | null, validFrom: string | null, validTo: string | null, confidence: number | null, createProduct: boolean, status: LeafletItemStatus, announcementId: string | null, bbox: { x: number, y: number, w: number, h: number } | null, candidates: Array<{ score: number, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }>, product: { netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, category: { id: string, name: string } | null }> } };

export type WithdrawPriceAnnouncementMutationVariables = Exact<{
  id: string;
  reason: string;
}>;


export type WithdrawPriceAnnouncementMutation = { withdrawPriceAnnouncement: boolean };

export type LeafletProductSuggestionsQueryVariables = Exact<{
  name?: string | null | undefined;
  first?: number | null | undefined;
}>;


export type LeafletProductSuggestionsQuery = { productSuggestions: Array<{ netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }> };

export type LeafletSourceFieldsFragment = { id: string, name: string, fetchKind: LeafletFetchKind, url: string, linkPattern: string | null, allowedHosts: Array<string>, enabled: boolean, checkIntervalHours: number, lastCheckedAt: string | null, lastError: string | null, termsNote: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } };

export type LeafletSourcesQueryVariables = Exact<{ [key: string]: never; }>;


export type LeafletSourcesQuery = { leafletSources: Array<{ id: string, name: string, fetchKind: LeafletFetchKind, url: string, linkPattern: string | null, allowedHosts: Array<string>, enabled: boolean, checkIntervalHours: number, lastCheckedAt: string | null, lastError: string | null, termsNote: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } }> };

export type CreateLeafletSourceMutationVariables = Exact<{
  input: LeafletSourceInput;
}>;


export type CreateLeafletSourceMutation = { createLeafletSource: { id: string, name: string, fetchKind: LeafletFetchKind, url: string, linkPattern: string | null, allowedHosts: Array<string>, enabled: boolean, checkIntervalHours: number, lastCheckedAt: string | null, lastError: string | null, termsNote: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } } };

export type UpdateLeafletSourceMutationVariables = Exact<{
  id: string;
  input: LeafletSourceInput;
}>;


export type UpdateLeafletSourceMutation = { updateLeafletSource: { id: string, name: string, fetchKind: LeafletFetchKind, url: string, linkPattern: string | null, allowedHosts: Array<string>, enabled: boolean, checkIntervalHours: number, lastCheckedAt: string | null, lastError: string | null, termsNote: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } } };

export type DeleteLeafletSourceMutationVariables = Exact<{
  id: string;
}>;


export type DeleteLeafletSourceMutation = { deleteLeafletSource: boolean };

export type CheckLeafletSourceNowMutationVariables = Exact<{
  id: string;
}>;


export type CheckLeafletSourceNowMutation = { checkLeafletSourceNow: { id: string, name: string, fetchKind: LeafletFetchKind, url: string, linkPattern: string | null, allowedHosts: Array<string>, enabled: boolean, checkIntervalHours: number, lastCheckedAt: string | null, lastError: string | null, termsNote: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } } };

export type UpdatePhotoMutationVariables = Exact<{
  id: string;
  caption?: string | null | undefined;
  sortOrder?: number | null | undefined;
  kind?: PhotoKind | null | undefined;
  lang?: string | null | undefined;
}>;


export type UpdatePhotoMutation = { updatePhoto: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } };

export type DeletePhotoMutationVariables = Exact<{
  id: string;
}>;


export type DeletePhotoMutation = { deletePhoto: boolean };

export type FlagPhotoMutationVariables = Exact<{
  recordId: string;
  reason?: string | null | undefined;
}>;


export type FlagPhotoMutation = { flagRecord: { flagCount: number, hidden: boolean } };

export type FlaggedRecordsQueryVariables = Exact<{
  recordType?: RecordType | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type FlaggedRecordsQuery = { flaggedRecords: { totalCount: number, items: Array<{ recordType: RecordType, recordId: string, flagCount: number, firstFlaggedAt: string, lastFlaggedAt: string, reasons: Array<string>, hidden: boolean, authorPublicUid: string | null, authorHandle: string | null, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photo: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } | null }> } };

export type ResolveFlagsMutationVariables = Exact<{
  recordType: RecordType;
  recordId: string;
  resolution: FlagResolution;
}>;


export type ResolveFlagsMutation = { resolveFlags: boolean };

export type DuplicateCandidatesQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type DuplicateCandidatesQuery = { duplicateCandidates: { totalCount: number, items: Array<{ score: number, left: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }, right: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }> } };

export type RenameGenericProductMutationVariables = Exact<{
  productId: string;
  name: string;
}>;


export type RenameGenericProductMutation = { renameGenericProduct: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } };

export type MergeProductsMutationVariables = Exact<{
  sourceId: string;
  targetId: string;
}>;


export type MergeProductsMutation = { mergeProducts: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } };

export type ModerationObservationsQueryVariables = Exact<{
  productId?: string | null | undefined;
  storeId?: string | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type ModerationObservationsQuery = { moderationObservations: { totalCount: number, items: Array<{ authorPublicUid: string | null, authorHandle: string | null, productPublication: { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean }, observation: { id: string, priceAmount: number, currency: string, priceKind: PriceKind, unitPrice: number | null, observedAt: string, status: ObservationStatus, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } } }> } };

export type SetObservationRejectedMutationVariables = Exact<{
  id: string;
  rejected: boolean;
  reason?: string | null | undefined;
}>;


export type SetObservationRejectedMutation = { setObservationRejected: { id: string, status: ObservationStatus } };

export type SetUserSuspendedMutationVariables = Exact<{
  publicUid: string;
  suspended: boolean;
  reason?: string | null | undefined;
}>;


export type SetUserSuspendedMutation = { setUserSuspended: boolean };

export type ModerationNoticesQueryVariables = Exact<{
  status?: NoticeStatus | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
  withSuggestedLinks?: boolean | null | undefined;
}>;


export type ModerationNoticesQuery = { moderationNotices: { totalCount: number, items: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> }> } };

export type NoticeDefaultValidUntilQueryVariables = Exact<{
  kind: NoticeKind;
  validFrom?: string | null | undefined;
}>;


export type NoticeDefaultValidUntilQuery = { noticeDefaultValidUntil: string | null };

export type SaveNoticeMutationVariables = Exact<{
  input: NoticeInput;
}>;


export type SaveNoticeMutation = { saveNotice: { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> } };

export type PublishNoticeMutationVariables = Exact<{
  id: string;
}>;


export type PublishNoticeMutation = { publishNotice: { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> } };

export type RejectNoticeMutationVariables = Exact<{
  id: string;
}>;


export type RejectNoticeMutation = { rejectNotice: { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> } };

export type WithdrawNoticeMutationVariables = Exact<{
  id: string;
  reason: string;
}>;


export type WithdrawNoticeMutation = { withdrawNotice: { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, status: NoticeStatus, origin: NoticeOrigin, lang: string, title: string, body: string, sourceUrl: string | null, sourceName: string | null, sourceLang: string | null, sourcePublishedAt: string | null, country: string, official: boolean, autoPublished: boolean, validFrom: string, validUntil: string | null, moderatorNote: string | null, createdAt: string, updatedAt: string, publishedAt: string | null, withdrawnAt: string | null, withdrawReason: string | null, category: { id: string, name: string } | null, translations: Array<{ lang: string, title: string, body: string, machineTranslated: boolean }>, links: Array<{ id: string, status: NoticeLinkStatus, confidence: number | null, reason: string | null, matchMethod: NoticeMatchMethod | null, lotText: string | null, chain: { id: string, name: string, chainType: ChainType, country: string } | null, product: { gtin: string | null, netContentUom: NetContentUom | null, id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null }> } };

export type MyProductsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyProductsQuery = { myProducts: { totalCount: number, items: Array<{ createdAt: string, publication: { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean }, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }> } };

export type MyStoresQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyStoresQuery = { myStores: { totalCount: number, items: Array<{ createdAt: string, publication: { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean }, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } }> } };

export type MyObservationsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyObservationsQuery = { myObservations: { totalCount: number, items: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, promoValidFrom: string | null, promoValidTo: string | null, observedAt: string, createdAt: string, converted: { amount: number, currency: string, rateDate: string } | null, publication: { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean }, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } }> } };

export type MyEditsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyEditsQuery = { myEdits: { totalCount: number, items: Array<{ recordType: RecordType, updatedAt: string, changedFields: Array<string>, publication: { state: PublicationState, confirmationsReceived: number | null, confirmationsRequired: number | null, verified: boolean }, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }> } };

export type MyReviewsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type MyReviewsQuery = { myReviews: { totalCount: number, items: Array<{ stars: number, text: string, createdAt: string, updatedAt: string | null, hidden: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } }> } };

export type ProductNoticesQueryVariables = Exact<{
  kind?: NoticeKind | null | undefined;
  sentiment?: NoticeSentiment | null | undefined;
  countries?: Array<string> | string | null | undefined;
  categories?: Array<string> | string | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type ProductNoticesQuery = { productNotices: { totalCount: number, hasMore: boolean, items: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> } };

export type MyNoticeMatchesQueryVariables = Exact<{
  categories?: Array<string> | string | null | undefined;
}>;


export type MyNoticeMatchesQuery = { myNoticeMatches: Array<{ matchedAt: string, notice: { id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> };

export type NewNoticeMatchesQueryVariables = Exact<{
  since?: string | null | undefined;
  categories?: Array<string> | string | null | undefined;
}>;


export type NewNoticeMatchesQuery = { myNoticeMatches: Array<{ matchedAt: string, notice: { id: string } }> };

export type NoticesForProductQueryVariables = Exact<{
  id: string;
}>;


export type NoticesForProductQuery = { product: { id: string, name: string, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> } | null };

export type SearchProductsQueryVariables = Exact<{
  query: string;
  storeId?: string | null | undefined;
  city?: string | null | undefined;
  categoryId?: string | null | undefined;
  country?: string | null | undefined;
  sort?: ProductSort | null | undefined;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type SearchProductsQuery = { searchProducts: { totalCount: number, hasMore: boolean, items: Array<{ observationCount: number, bestPrice: number | null, bestUnitPrice: number | null, currency: string | null, bestPriceObservations: number | null, lastObservedAt: string | null, qualityAverage: number | null, qualityCount: number, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }, converted: { amount: number, currency: string, rateDate: string } | null, convertedUnit: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }> } };

export type SearchFacetsQueryVariables = Exact<{
  country?: string | null | undefined;
}>;


export type SearchFacetsQuery = { searchFacets: { cities: Array<string>, stores: Array<{ id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }> } };

export type ProductQueryVariables = Exact<{
  id: string;
}>;


export type ProductQuery = { product: { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, announcements: Array<{ id: string, priceAmount: number, currency: string, priceKind: PriceKind, quantityBasis: QuantityBasis, multibuyQty: number | null, multibuyTotal: number | null, regularPrice: number | null, unitPrice: number | null, validFrom: string, validTo: string, chain: { id: string, name: string, country: string }, converted: { amount: number, currency: string, rateDate: string } | null }>, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> } | null };

export type ProductLookupByCodeQueryVariables = Exact<{
  code: string;
}>;


export type ProductLookupByCodeQuery = { productLookupByCode: { status: ProductLookupStatus, product: { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> } | null, candidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, unitBase: UnitBase | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, category: { id: string, name: string, slug: string, path: string } | null, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, images: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }> } | null } };

export type ProductSuggestionsQueryVariables = Exact<{
  name?: string | null | undefined;
  storeId?: string | null | undefined;
  first?: number | null | undefined;
}>;


export type ProductSuggestionsQuery = { productSuggestions: Array<{ id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }> };

export type CategoriesQueryVariables = Exact<{ [key: string]: never; }>;


export type CategoriesQuery = { categories: Array<{ id: string, name: string, slug: string, path: string, sortOrder: number }> };

export type CreateProductMutationVariables = Exact<{
  input: CreateProductInput;
}>;


export type CreateProductMutation = { createProduct: { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> } };

export type CreateProductFromOffMutationVariables = Exact<{
  input: CreateProductFromOffInput;
}>;


export type CreateProductFromOffMutation = { createProductFromOff: { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> } };

export type UpdateProductMutationVariables = Exact<{
  id: string;
  input: UpdateProductInput;
}>;


export type UpdateProductMutation = { updateProduct: { gtin: string | null, myQualityRating: number | null, reviewCount: number, myReviewText: string | null, id: string, name: string, nameLang: string | null, catalogSource: CatalogDataSource, catalogAttribution: string | null, unitBase: UnitBase, netContentValue: number | null, netContentUom: NetContentUom | null, netContentBase: number, piecesInPack: number | null, isVariableWeight: boolean, status: ProductStatus, isGeneric: boolean, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, names: Array<{ lang: string | null, name: string, source: CatalogDataSource, editedByMe: boolean }>, externalImages: Array<{ url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string }>, stats: { observationCount: number, storeCount: number, lastObservedAt: string | null, bestPrice: number | null, bestUnitPrice: number | null, bestPriceCurrency: string | null, bestPriceConverted: { amount: number, currency: string, rateDate: string } | null, cheapestStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null }, quality: { average: number | null, count: number }, externalLinks: Array<{ kind: ExternalLinkKind, label: string, url: string, attribution: string }>, myPrices: Array<{ priceKind: PriceKind, priceAmount: number, unitPrice: number | null, currency: string, observedAt: string, promoValidFrom: string | null, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }>, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, storeLabels: Array<{ label: string, chainName: string | null, storeName: string | null, lastSeenAt: string }>, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }>, externalImage: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null, prices: Array<{ priceKind: PriceKind, unitPrice: number | null, priceAmount: number | null, currency: string, nObs: number, nEff: number, lastObservedAt: string | null, confidence: Confidence, promoValidTo: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }, converted: { amount: number, currency: string, rateDate: string } | null }> } };

export type RematchReceiptItemMutationVariables = Exact<{
  productId: string;
  targetId: string;
}>;


export type RematchReceiptItemMutation = { rematchReceiptItem: { merged: boolean, votes: number, votesRequired: number, product: { id: string, name: string } } };

export type FlagProductMutationVariables = Exact<{
  recordId: string;
  reason?: string | null | undefined;
}>;


export type FlagProductMutation = { flagRecord: { flagCount: number, hidden: boolean } };

export type FlagReviewMutationVariables = Exact<{
  recordId: string;
  reason?: string | null | undefined;
}>;


export type FlagReviewMutation = { flagRecord: { flagCount: number, hidden: boolean } };

export type PriceHistoryQueryVariables = Exact<{
  productId: string;
  priceKind?: PriceKind | null | undefined;
  days?: number | null | undefined;
}>;


export type PriceHistoryQuery = { priceHistory: { priceKind: PriceKind, days: number, currency: string, displayCurrency: string | null, rateAttribution: string | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, points: Array<{ day: string, priceAmount: number | null, unitPrice: number, nObs: number, storeCount: number, convertedUnitPrice: number | null, convertedPriceAmount: number | null }> } };

export type RateProductMutationVariables = Exact<{
  productId: string;
  stars: number;
}>;


export type RateProductMutation = { rateProduct: { average: number | null, count: number } };

export type ProductReviewsQueryVariables = Exact<{
  productId: string;
  first?: number | null | undefined;
  offset?: number | null | undefined;
}>;


export type ProductReviewsQuery = { productReviews: { totalCount: number, hasMore: boolean, loginRequired: boolean, items: Array<{ id: string, stars: number, text: string, authorPublicUid: string, authorName: string, createdAt: string, updatedAt: string | null, mine: boolean }> } };

export type SaveProductReviewTextMutationVariables = Exact<{
  productId: string;
  text: string;
}>;


export type SaveProductReviewTextMutation = { saveProductReviewText: { stars: number, text: string | null, updatedAt: string | null } };

export type DeleteProductReviewTextMutationVariables = Exact<{
  productId: string;
}>;


export type DeleteProductReviewTextMutation = { deleteProductReviewText: { stars: number, text: string | null, updatedAt: string | null } };

export type SubmitObservationsMutationVariables = Exact<{
  input: SubmitObservationsInput;
}>;


export type SubmitObservationsMutation = { submitObservations: Array<{ id: string, priceAmount: number, currency: string, unitPrice: number | null, priceKind: PriceKind, quantityBasis: QuantityBasis, promoValidFrom: string | null, promoValidTo: string | null, observedAt: string, status: ObservationStatus }> };

export type ReceiptListFieldsFragment = { id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } };

export type ReceiptLineFieldsFragment = { id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> };

export type ReceiptDetailFieldsFragment = { storeAddressRaw: string | null, storeIcoRaw: string | null, storeCountryRaw: string | null, printedCurrency: string | null, storeCurrency: string | null, sumStatus: ReceiptSumStatus, computedTotal: number | null, loyaltyCardUsed: boolean | null, imagePaths: Array<string>, id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, suggestedStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lines: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }>, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } };

export type ReceiptSummaryQueryVariables = Exact<{ [key: string]: never; }>;


export type ReceiptSummaryQuery = { receiptSummary: { unseenCount: number, consentVersion: number } };

export type MyReceiptsQueryVariables = Exact<{
  first?: number | null | undefined;
  offset?: number | null | undefined;
  filter?: ReceiptListFilter | null | undefined;
  country?: string | null | undefined;
}>;


export type MyReceiptsQuery = { myReceipts: { totalCount: number, hasMore: boolean, items: Array<{ id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } }>, filterCounts: { all: number, toReview: number, processing: number, done: number, failed: number } } };

export type ReceiptQueryVariables = Exact<{
  id: string;
  country?: string | null | undefined;
}>;


export type ReceiptQuery = { receipt: { storeAddressRaw: string | null, storeIcoRaw: string | null, storeCountryRaw: string | null, printedCurrency: string | null, storeCurrency: string | null, sumStatus: ReceiptSumStatus, computedTotal: number | null, loyaltyCardUsed: boolean | null, imagePaths: Array<string>, id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, suggestedStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lines: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }>, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } } | null };

export type ReceiptLineSuggestionsQueryVariables = Exact<{
  lineId: string;
  query?: string | null | undefined;
  first?: number | null | undefined;
}>;


export type ReceiptLineSuggestionsQuery = { receiptLineSuggestions: Array<{ id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null }> };

export type ReceiptLineProductDefaultsQueryVariables = Exact<{
  lineId: string;
}>;


export type ReceiptLineProductDefaultsQuery = { receiptLineProductDefaults: { name: string | null, code: string | null, categorySource: ProductDefaultSource | null, netContentValue: number | null, netContentUom: NetContentUom | null, isVariableWeight: boolean, netContentSource: ProductDefaultSource | null, category: { id: string } | null } | null };

export type SubmitElectronicReceiptMutationVariables = Exact<{
  input: ElectronicReceiptInput;
}>;


export type SubmitElectronicReceiptMutation = { submitElectronicReceipt: { id: string } };

export type UpdateReceiptHeaderMutationVariables = Exact<{
  id: string;
  storeId?: string | null | undefined;
  purchasedAt?: string | null | undefined;
  country?: string | null | undefined;
}>;


export type UpdateReceiptHeaderMutation = { updateReceiptHeader: { storeAddressRaw: string | null, storeIcoRaw: string | null, storeCountryRaw: string | null, printedCurrency: string | null, storeCurrency: string | null, sumStatus: ReceiptSumStatus, computedTotal: number | null, loyaltyCardUsed: boolean | null, imagePaths: Array<string>, id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, suggestedStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lines: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }>, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } } };

export type SetReceiptLoyaltyCardMutationVariables = Exact<{
  id: string;
  used?: boolean | null | undefined;
  country?: string | null | undefined;
}>;


export type SetReceiptLoyaltyCardMutation = { setReceiptLoyaltyCard: { storeAddressRaw: string | null, storeIcoRaw: string | null, storeCountryRaw: string | null, printedCurrency: string | null, storeCurrency: string | null, sumStatus: ReceiptSumStatus, computedTotal: number | null, loyaltyCardUsed: boolean | null, imagePaths: Array<string>, id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, suggestedStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lines: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }>, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } } };

export type MatchReceiptLineMutationVariables = Exact<{
  lineId: string;
  productId: string;
  newProduct?: boolean | null | undefined;
}>;


export type MatchReceiptLineMutation = { matchReceiptLine: { id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> } };

export type IgnoreReceiptLineMutationVariables = Exact<{
  lineId: string;
}>;


export type IgnoreReceiptLineMutation = { ignoreReceiptLine: { id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> } };

export type UnmatchReceiptLineMutationVariables = Exact<{
  lineId: string;
}>;


export type UnmatchReceiptLineMutation = { unmatchReceiptLine: { id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> } };

export type ConfirmReceiptLinesMutationVariables = Exact<{
  receiptId: string;
  lineIds: Array<string> | string;
  publishUnmatched?: boolean | null | undefined;
  country?: string | null | undefined;
}>;


export type ConfirmReceiptLinesMutation = { confirmReceiptLines: { confirmed: number, receipt: { storeAddressRaw: string | null, storeIcoRaw: string | null, storeCountryRaw: string | null, printedCurrency: string | null, storeCurrency: string | null, sumStatus: ReceiptSumStatus, computedTotal: number | null, loyaltyCardUsed: boolean | null, imagePaths: Array<string>, id: string, origin: ReceiptOrigin, processingStatus: ReceiptProcessingStatus, reviewStatus: ReceiptReviewStatus, createdAt: string, processedAt: string | null, purchasedAt: string | null, storeNameRaw: string | null, totalAmount: number | null, currency: string | null, unseen: boolean, imagesDeletedAt: string | null, suggestedStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lines: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }>, conversion: { currency: string, rate: number, rateDate: string } | null, store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, lineCounts: { total: number, unmatched: number, suggested: number, matched: number, ignored: number } }, skipped: Array<{ id: string, lineNo: number, labelRaw: string, labelDisplay: string | null, internalCode: string | null, quantity: number | null, quantityUnit: QuantityUnit, unitPrice: number | null, lineTotal: number | null, discountAmount: number | null, priceKind: PriceKind, discountPriceKind: PriceKind | null, status: ReceiptLineStatus, matchSource: ReceiptMatchSource | null, observationId: string | null, confirmed: boolean, skipReason: string | null, nonProduct: boolean, suspicious: boolean, product: { id: string, name: string, nameLang: string | null, unitBase: UnitBase, netContentValue: number | null, isVariableWeight: boolean, isGeneric: boolean, status: ProductStatus, catalogScope: ProductScope, createdVia: ProductCreatedVia, verified: boolean, editedByMe: boolean, brand: { id: string, name: string, slug: string } | null, category: { id: string, name: string, slug: string, path: string }, scopeChain: { id: string, name: string, chainType: ChainType } | null, scopeStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null, noticeBadge: { sentiment: NoticeSentiment, severity: NoticeSeverity } | null } | null, offCandidate: { code: string, name: string | null, nameLang: string | null, brandName: string | null, netContentValue: number | null, netContentUom: NetContentUom | null, sourceUrl: string, attribution: string, image: { url: string, thumbnailUrl: string, kind: PhotoKind, lang: string | null, attribution: string } | null } | null, notices: Array<{ id: string, kind: NoticeKind, sentiment: NoticeSentiment, severity: NoticeSeverity, lang: string, title: string, body: string, sourceUrl: string, sourceName: string | null, sourceLang: string | null, country: string, official: boolean, sourcePublishedAt: string | null, validFrom: string, validUntil: string | null, publishedAt: string, links: Array<{ id: string, lotText: string | null, hasProduct: boolean, chain: { id: string, name: string, country: string } | null, product: { id: string, name: string, photos: Array<{ id: string, thumbnailUrl: string }>, externalImage: { thumbnailUrl: string, attribution: string } | null } | null }> }> }> } };

export type MarkReceiptSeenMutationVariables = Exact<{
  id: string;
}>;


export type MarkReceiptSeenMutation = { markReceiptSeen: { id: string, unseen: boolean } };

export type DeleteReceiptMutationVariables = Exact<{
  id: string;
}>;


export type DeleteReceiptMutation = { deleteReceipt: boolean };

export type NearbyStoresQueryVariables = Exact<{
  lat: number;
  lon: number;
  radiusKm?: number | null | undefined;
}>;


export type NearbyStoresQuery = { nearbyStores: Array<{ id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }> };

export type SearchStoresQueryVariables = Exact<{
  query?: string | null | undefined;
  city?: string | null | undefined;
  first?: number | null | undefined;
}>;


export type SearchStoresQuery = { searchStores: { totalCount: number, hasMore: boolean, items: Array<{ id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null }> } };

export type StoreQueryVariables = Exact<{
  id: string;
}>;


export type StoreQuery = { store: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, photos: Array<{ id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null }>, chain: { id: string, name: string, chainType: ChainType, country: string } | null } | null };

export type CreateStoreMutationVariables = Exact<{
  input: CreateStoreInput;
}>;


export type CreateStoreMutation = { createStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } };

export type UpdateStoreMutationVariables = Exact<{
  id: string;
  input: UpdateStoreInput;
}>;


export type UpdateStoreMutation = { updateStore: { id: string, name: string, street: string | null, city: string, postalCode: string | null, country: string, lat: number | null, lon: number | null, geoSource: GeoSource, ico: string | null, url: string | null, verified: boolean, editedByMe: boolean, pendingConfirmation: boolean, chain: { id: string, name: string, chainType: ChainType, country: string } | null } };

export type FlagStoreMutationVariables = Exact<{
  recordId: string;
  reason?: string | null | undefined;
}>;


export type FlagStoreMutation = { flagRecord: { flagCount: number, hidden: boolean } };

export type OsmStoresAtAddressQueryVariables = Exact<{
  name?: string | null | undefined;
  street?: string | null | undefined;
  city: string;
  postalCode?: string | null | undefined;
  country?: string | null | undefined;
  searchOtherCountries?: boolean | null | undefined;
}>;


export type OsmStoresAtAddressQuery = { osmStoresAtAddress: { status: OsmLookupStatus, attribution: string, candidates: Array<{ name: string, street: string | null, city: string | null, postalCode: string | null, country: string | null, lat: number, lon: number, osmRef: string, brand: string | null }> } };

export type GeocodeAddressQueryVariables = Exact<{
  street?: string | null | undefined;
  city: string;
  postalCode?: string | null | undefined;
  country?: string | null | undefined;
  searchOtherCountries?: boolean | null | undefined;
}>;


export type GeocodeAddressQuery = { geocodeAddress: { status: OsmLookupStatus, attribution: string, candidates: Array<{ lat: number, lon: number, displayName: string, osmRef: string, country: string | null }>, areas: Array<{ lat: number, lon: number, displayName: string, osmRef: string, country: string | null }> } };

export type ReverseGeocodeQueryVariables = Exact<{
  lat: number;
  lon: number;
}>;


export type ReverseGeocodeQuery = { reverseGeocode: { status: OsmLookupStatus, street: string | null, city: string | null, postalCode: string | null, country: string | null, osmRef: string | null, attribution: string } };

export type ChainsQueryVariables = Exact<{
  query?: string | null | undefined;
  country?: string | null | undefined;
  first?: number | null | undefined;
}>;


export type ChainsQuery = { chains: Array<{ id: string, name: string, chainType: ChainType, country: string, aliases: Array<string> }> };

export type CompanyByIcoQueryVariables = Exact<{
  ico: string;
}>;


export type CompanyByIcoQuery = { companyByIco: { ico: string, name: string, street: string | null, city: string | null, postalCode: string | null } | null };

export type MeQueryVariables = Exact<{ [key: string]: never; }>;


export type MeQuery = { me: { publicHandle: string, displayName: string | null, createdAt: string, trusted: boolean, moderator: boolean, admin: boolean, locale: string | null, country: string | null, profile: { firstName: string | null, lastName: string | null, phone: string | null, contactEmail: string | null, loginEmail: string, visibility: ProfileVisibility, visibleFields: Array<{ field: ProfileField, audience: Audience }>, avatar: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } | null } } | null };

export type SetLocaleMutationVariables = Exact<{
  locale: string;
  country?: string | null | undefined;
  initialCountry?: string | null | undefined;
}>;


export type SetLocaleMutation = { setLocale: { country: string | null } };

export type UpdateProfileMutationVariables = Exact<{
  input: UpdateProfileInput;
}>;


export type UpdateProfileMutation = { updateProfile: { publicHandle: string, displayName: string | null, profile: { firstName: string | null, lastName: string | null, phone: string | null, contactEmail: string | null, loginEmail: string, visibility: ProfileVisibility, visibleFields: Array<{ field: ProfileField, audience: Audience }>, avatar: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } | null } } };

export type DeleteAvatarMutationVariables = Exact<{ [key: string]: never; }>;


export type DeleteAvatarMutation = { deleteAvatar: { publicHandle: string, displayName: string | null, profile: { firstName: string | null, lastName: string | null, phone: string | null, contactEmail: string | null, loginEmail: string, visibility: ProfileVisibility, visibleFields: Array<{ field: ProfileField, audience: Audience }>, avatar: { id: string, url: string, thumbnailUrl: string, width: number, height: number, caption: string | null, mine: boolean, hidden: boolean, attribution: string, kind: PhotoKind, lang: string | null } | null } } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const AdminChainFieldsFragmentDoc = new TypedDocumentString(`
    fragment AdminChainFields on AdminRetailChain {
  id
  externalId
  name
  country
  category
  format
  owner
  status
  storeCount
  storeCountQualifier
  storeCountAsOf
  aliases
  note
  verified
  sourceUrl
  hidden
  lockedFields
  version
}
    `, {"fragmentName":"AdminChainFields"}) as unknown as TypedDocumentString<AdminChainFieldsFragment, unknown>;
export const AdminFeedbackThreadFieldsFragmentDoc = new TypedDocumentString(`
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}
    `, {"fragmentName":"AdminFeedbackThreadFields"}) as unknown as TypedDocumentString<AdminFeedbackThreadFieldsFragment, unknown>;
export const FeedbackThreadDetailFieldsFragmentDoc = new TypedDocumentString(`
    fragment FeedbackThreadDetailFields on FeedbackThreadDetail {
  id
  type
  subject
  status
  createdAt
  lastActivityAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
  }
  canReply
}
    `, {"fragmentName":"FeedbackThreadDetailFields"}) as unknown as TypedDocumentString<FeedbackThreadDetailFieldsFragment, unknown>;
export const PhotoFieldsFragmentDoc = new TypedDocumentString(`
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
    `, {"fragmentName":"PhotoFields"}) as unknown as TypedDocumentString<PhotoFieldsFragment, unknown>;
export const ProfileFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProfileFields on Profile {
  firstName
  lastName
  phone
  contactEmail
  loginEmail
  visibility
  visibleFields {
    field
    audience
  }
  avatar {
    ...PhotoFields
  }
}
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}`, {"fragmentName":"ProfileFields"}) as unknown as TypedDocumentString<ProfileFieldsFragment, unknown>;
export const StoreFieldsFragmentDoc = new TypedDocumentString(`
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
    `, {"fragmentName":"StoreFields"}) as unknown as TypedDocumentString<StoreFieldsFragment, unknown>;
export const StoreDetailFieldsFragmentDoc = new TypedDocumentString(`
    fragment StoreDetailFields on Store {
  ...StoreFields
  photos {
    ...PhotoFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}`, {"fragmentName":"StoreDetailFields"}) as unknown as TypedDocumentString<StoreDetailFieldsFragment, unknown>;
export const ConvertedPriceFieldsFragmentDoc = new TypedDocumentString(`
    fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
    `, {"fragmentName":"ConvertedPriceFields"}) as unknown as TypedDocumentString<ConvertedPriceFieldsFragment, unknown>;
export const PriceAnnouncementFieldsFragmentDoc = new TypedDocumentString(`
    fragment PriceAnnouncementFields on PriceAnnouncement {
  id
  chain {
    id
    name
    country
  }
  priceAmount
  currency
  priceKind
  quantityBasis
  multibuyQty
  multibuyTotal
  regularPrice
  unitPrice
  converted {
    ...ConvertedPriceFields
  }
  validFrom
  validTo
}
    fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}`, {"fragmentName":"PriceAnnouncementFields"}) as unknown as TypedDocumentString<PriceAnnouncementFieldsFragment, unknown>;
export const PriceCurrentFieldsFragmentDoc = new TypedDocumentString(`
    fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}`, {"fragmentName":"PriceCurrentFields"}) as unknown as TypedDocumentString<PriceCurrentFieldsFragment, unknown>;
export const ProductFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}`, {"fragmentName":"ProductFields"}) as unknown as TypedDocumentString<ProductFieldsFragment, unknown>;
export const ProductNoticeFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
    `, {"fragmentName":"ProductNoticeFields"}) as unknown as TypedDocumentString<ProductNoticeFieldsFragment, unknown>;
export const ProductDetailFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}`, {"fragmentName":"ProductDetailFields"}) as unknown as TypedDocumentString<ProductDetailFieldsFragment, unknown>;
export const PublicationStatusFieldsFragmentDoc = new TypedDocumentString(`
    fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}
    `, {"fragmentName":"PublicationStatusFields"}) as unknown as TypedDocumentString<PublicationStatusFieldsFragment, unknown>;
export const ProductReviewFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProductReviewFields on ProductReview {
  id
  stars
  text
  authorPublicUid
  authorName
  createdAt
  updatedAt
  mine
}
    `, {"fragmentName":"ProductReviewFields"}) as unknown as TypedDocumentString<ProductReviewFieldsFragment, unknown>;
export const ProductSummaryFieldsFragmentDoc = new TypedDocumentString(`
    fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`, {"fragmentName":"ProductSummaryFields"}) as unknown as TypedDocumentString<ProductSummaryFieldsFragment, unknown>;
export const SearchItemFieldsFragmentDoc = new TypedDocumentString(`
    fragment SearchItemFields on ProductSearchItem {
  product {
    ...ProductSummaryFields
  }
  observationCount
  bestPrice
  bestUnitPrice
  currency
  bestPriceObservations
  lastObservedAt
  qualityAverage
  qualityCount
  converted {
    ...ConvertedPriceFields
  }
  convertedUnit {
    ...ConvertedPriceFields
  }
  cheapestStore {
    ...StoreFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`, {"fragmentName":"SearchItemFields"}) as unknown as TypedDocumentString<SearchItemFieldsFragment, unknown>;
export const ModerationNoticeFieldsFragmentDoc = new TypedDocumentString(`
    fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`, {"fragmentName":"ModerationNoticeFields"}) as unknown as TypedDocumentString<ModerationNoticeFieldsFragment, unknown>;
export const LeafletSummaryFieldsFragmentDoc = new TypedDocumentString(`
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
    `, {"fragmentName":"LeafletSummaryFields"}) as unknown as TypedDocumentString<LeafletSummaryFieldsFragment, unknown>;
export const LeafletItemFieldsFragmentDoc = new TypedDocumentString(`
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`, {"fragmentName":"LeafletItemFields"}) as unknown as TypedDocumentString<LeafletItemFieldsFragment, unknown>;
export const LeafletDetailFieldsFragmentDoc = new TypedDocumentString(`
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`, {"fragmentName":"LeafletDetailFields"}) as unknown as TypedDocumentString<LeafletDetailFieldsFragment, unknown>;
export const LeafletSourceFieldsFragmentDoc = new TypedDocumentString(`
    fragment LeafletSourceFields on LeafletSource {
  id
  chain {
    id
    name
    chainType
    country
  }
  name
  fetchKind
  url
  linkPattern
  allowedHosts
  enabled
  checkIntervalHours
  lastCheckedAt
  lastError
  termsNote
}
    `, {"fragmentName":"LeafletSourceFields"}) as unknown as TypedDocumentString<LeafletSourceFieldsFragment, unknown>;
export const ReceiptListFieldsFragmentDoc = new TypedDocumentString(`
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`, {"fragmentName":"ReceiptListFields"}) as unknown as TypedDocumentString<ReceiptListFieldsFragment, unknown>;
export const ReceiptLineFieldsFragmentDoc = new TypedDocumentString(`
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`, {"fragmentName":"ReceiptLineFields"}) as unknown as TypedDocumentString<ReceiptLineFieldsFragment, unknown>;
export const ReceiptDetailFieldsFragmentDoc = new TypedDocumentString(`
    fragment ReceiptDetailFields on Receipt {
  ...ReceiptListFields
  storeAddressRaw
  storeIcoRaw
  storeCountryRaw
  printedCurrency
  storeCurrency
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}`, {"fragmentName":"ReceiptDetailFields"}) as unknown as TypedDocumentString<ReceiptDetailFieldsFragment, unknown>;
export const AdminChainsDocument = new TypedDocumentString(`
    query AdminChains($query: String, $country: String, $status: ChainStatus, $hidden: Boolean, $first: Int, $offset: Int) {
  adminChains(
    query: $query
    country: $country
    status: $status
    hidden: $hidden
    first: $first
    offset: $offset
  ) {
    total
    items {
      ...AdminChainFields
    }
  }
}
    fragment AdminChainFields on AdminRetailChain {
  id
  externalId
  name
  country
  category
  format
  owner
  status
  storeCount
  storeCountQualifier
  storeCountAsOf
  aliases
  note
  verified
  sourceUrl
  hidden
  lockedFields
  version
}`) as unknown as TypedDocumentString<AdminChainsQuery, AdminChainsQueryVariables>;
export const CreateChainDocument = new TypedDocumentString(`
    mutation CreateChain($country: String!, $input: RetailChainInput!) {
  createChain(country: $country, input: $input) {
    ...AdminChainFields
  }
}
    fragment AdminChainFields on AdminRetailChain {
  id
  externalId
  name
  country
  category
  format
  owner
  status
  storeCount
  storeCountQualifier
  storeCountAsOf
  aliases
  note
  verified
  sourceUrl
  hidden
  lockedFields
  version
}`) as unknown as TypedDocumentString<CreateChainMutation, CreateChainMutationVariables>;
export const UpdateChainDocument = new TypedDocumentString(`
    mutation UpdateChain($id: ID!, $version: Int!, $input: RetailChainInput!) {
  updateChain(id: $id, version: $version, input: $input) {
    ...AdminChainFields
  }
}
    fragment AdminChainFields on AdminRetailChain {
  id
  externalId
  name
  country
  category
  format
  owner
  status
  storeCount
  storeCountQualifier
  storeCountAsOf
  aliases
  note
  verified
  sourceUrl
  hidden
  lockedFields
  version
}`) as unknown as TypedDocumentString<UpdateChainMutation, UpdateChainMutationVariables>;
export const SetChainHiddenDocument = new TypedDocumentString(`
    mutation SetChainHidden($id: ID!, $hidden: Boolean!) {
  setChainHidden(id: $id, hidden: $hidden) {
    ...AdminChainFields
  }
}
    fragment AdminChainFields on AdminRetailChain {
  id
  externalId
  name
  country
  category
  format
  owner
  status
  storeCount
  storeCountQualifier
  storeCountAsOf
  aliases
  note
  verified
  sourceUrl
  hidden
  lockedFields
  version
}`) as unknown as TypedDocumentString<SetChainHiddenMutation, SetChainHiddenMutationVariables>;
export const AdminFeedbackThreadsDocument = new TypedDocumentString(`
    query AdminFeedbackThreads($type: FeedbackThreadType, $status: FeedbackThreadStatus, $first: Int, $offset: Int) {
  adminFeedbackThreads(
    type: $type
    status: $status
    first: $first
    offset: $offset
  ) {
    items {
      id
      type
      subject
      status
      authorPseudonym
      createdAt
      lastActivityAt
      unreadCount
    }
    totalCount
    hasMore
    unreadTotal
  }
}
    `) as unknown as TypedDocumentString<AdminFeedbackThreadsQuery, AdminFeedbackThreadsQueryVariables>;
export const AdminFeedbackUnreadCountDocument = new TypedDocumentString(`
    query AdminFeedbackUnreadCount {
  adminFeedbackUnreadCount
}
    `) as unknown as TypedDocumentString<AdminFeedbackUnreadCountQuery, AdminFeedbackUnreadCountQueryVariables>;
export const AdminFeedbackThreadDocument = new TypedDocumentString(`
    query AdminFeedbackThread($id: ID!) {
  adminFeedbackThread(id: $id) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<AdminFeedbackThreadQuery, AdminFeedbackThreadQueryVariables>;
export const FeedbackRatingsDocument = new TypedDocumentString(`
    query FeedbackRatings($first: Int, $offset: Int) {
  feedbackRatings(first: $first, offset: $offset) {
    items {
      id
      value
      comment
      clientKind
      appVersion
      createdAt
    }
    totalCount
    hasMore
    upCount
    downCount
  }
}
    `) as unknown as TypedDocumentString<FeedbackRatingsQuery, FeedbackRatingsQueryVariables>;
export const AdminReplyFeedbackDocument = new TypedDocumentString(`
    mutation AdminReplyFeedback($id: ID!, $body: String!) {
  adminReplyFeedback(id: $id, body: $body) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<AdminReplyFeedbackMutation, AdminReplyFeedbackMutationVariables>;
export const AdminAddFeedbackNoteDocument = new TypedDocumentString(`
    mutation AdminAddFeedbackNote($id: ID!, $body: String!) {
  adminAddFeedbackNote(id: $id, body: $body) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<AdminAddFeedbackNoteMutation, AdminAddFeedbackNoteMutationVariables>;
export const SetFeedbackThreadStatusDocument = new TypedDocumentString(`
    mutation SetFeedbackThreadStatus($id: ID!, $status: FeedbackThreadStatus!) {
  setFeedbackThreadStatus(id: $id, status: $status) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<SetFeedbackThreadStatusMutation, SetFeedbackThreadStatusMutationVariables>;
export const SetFeedbackMessageHiddenDocument = new TypedDocumentString(`
    mutation SetFeedbackMessageHidden($id: ID!, $hidden: Boolean!) {
  setFeedbackMessageHidden(id: $id, hidden: $hidden) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<SetFeedbackMessageHiddenMutation, SetFeedbackMessageHiddenMutationVariables>;
export const BlockFeedbackUserDocument = new TypedDocumentString(`
    mutation BlockFeedbackUser($threadId: ID!, $reason: String!, $until: DateTime) {
  blockFeedbackUser(threadId: $threadId, reason: $reason, until: $until) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<BlockFeedbackUserMutation, BlockFeedbackUserMutationVariables>;
export const UnblockFeedbackUserDocument = new TypedDocumentString(`
    mutation UnblockFeedbackUser($threadId: ID!) {
  unblockFeedbackUser(threadId: $threadId) {
    ...AdminFeedbackThreadFields
  }
}
    fragment AdminFeedbackThreadFields on AdminFeedbackThread {
  id
  type
  subject
  status
  authorPseudonym
  createdAt
  lastActivityAt
  closedAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
    internal
    hidden
  }
  authorBlock {
    reason
    until
    createdAt
  }
}`) as unknown as TypedDocumentString<UnblockFeedbackUserMutation, UnblockFeedbackUserMutationVariables>;
export const AdminFeedbackBlocksDocument = new TypedDocumentString(`
    query AdminFeedbackBlocks {
  adminFeedbackBlocks {
    id
    authorPseudonym
    reason
    until
    createdAt
  }
}
    `) as unknown as TypedDocumentString<AdminFeedbackBlocksQuery, AdminFeedbackBlocksQueryVariables>;
export const RemoveFeedbackBlockDocument = new TypedDocumentString(`
    mutation RemoveFeedbackBlock($id: ID!) {
  removeFeedbackBlock(id: $id)
}
    `) as unknown as TypedDocumentString<RemoveFeedbackBlockMutation, RemoveFeedbackBlockMutationVariables>;
export const CountriesDocument = new TypedDocumentString(`
    query Countries {
  countries {
    code
    currency
    defaultLocale
  }
}
    `) as unknown as TypedDocumentString<CountriesQuery, CountriesQueryVariables>;
export const FeedbackUnreadCountDocument = new TypedDocumentString(`
    query FeedbackUnreadCount {
  feedbackUnreadCount
}
    `) as unknown as TypedDocumentString<FeedbackUnreadCountQuery, FeedbackUnreadCountQueryVariables>;
export const FeedbackSettingsDocument = new TypedDocumentString(`
    query FeedbackSettings {
  feedbackSettings {
    githubIssuesUrl
    minSubjectLength
    maxSubjectLength
    maxBodyLength
    maxRatingCommentLength
    promptAfterUses
    promptAfterDays
    promptSnoozeDays
    promptMaxDismissals
  }
}
    `) as unknown as TypedDocumentString<FeedbackSettingsQuery, FeedbackSettingsQueryVariables>;
export const MyFeedbackThreadsDocument = new TypedDocumentString(`
    query MyFeedbackThreads($first: Int, $offset: Int) {
  myFeedbackThreads(first: $first, offset: $offset) {
    items {
      id
      type
      subject
      status
      createdAt
      lastActivityAt
      unreadCount
    }
    totalCount
    hasMore
    unreadCount
    canWrite
  }
}
    `) as unknown as TypedDocumentString<MyFeedbackThreadsQuery, MyFeedbackThreadsQueryVariables>;
export const MyFeedbackThreadDocument = new TypedDocumentString(`
    query MyFeedbackThread($id: ID!) {
  myFeedbackThread(id: $id) {
    ...FeedbackThreadDetailFields
  }
}
    fragment FeedbackThreadDetailFields on FeedbackThreadDetail {
  id
  type
  subject
  status
  createdAt
  lastActivityAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
  }
  canReply
}`) as unknown as TypedDocumentString<MyFeedbackThreadQuery, MyFeedbackThreadQueryVariables>;
export const CreateFeedbackThreadDocument = new TypedDocumentString(`
    mutation CreateFeedbackThread($input: CreateFeedbackThreadInput!) {
  createFeedbackThread(input: $input) {
    ...FeedbackThreadDetailFields
  }
}
    fragment FeedbackThreadDetailFields on FeedbackThreadDetail {
  id
  type
  subject
  status
  createdAt
  lastActivityAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
  }
  canReply
}`) as unknown as TypedDocumentString<CreateFeedbackThreadMutation, CreateFeedbackThreadMutationVariables>;
export const ReplyFeedbackThreadDocument = new TypedDocumentString(`
    mutation ReplyFeedbackThread($id: ID!, $body: String!) {
  replyFeedbackThread(id: $id, body: $body) {
    ...FeedbackThreadDetailFields
  }
}
    fragment FeedbackThreadDetailFields on FeedbackThreadDetail {
  id
  type
  subject
  status
  createdAt
  lastActivityAt
  techInfo {
    appVersion
    platform
    os
    locale
  }
  messages {
    id
    authorKind
    body
    createdAt
  }
  canReply
}`) as unknown as TypedDocumentString<ReplyFeedbackThreadMutation, ReplyFeedbackThreadMutationVariables>;
export const DeleteFeedbackThreadDocument = new TypedDocumentString(`
    mutation DeleteFeedbackThread($id: ID!) {
  deleteFeedbackThread(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteFeedbackThreadMutation, DeleteFeedbackThreadMutationVariables>;
export const SubmitFeedbackRatingDocument = new TypedDocumentString(`
    mutation SubmitFeedbackRating($value: FeedbackRatingValue!, $comment: String, $appVersion: String) {
  submitFeedbackRating(value: $value, comment: $comment, appVersion: $appVersion)
}
    `) as unknown as TypedDocumentString<SubmitFeedbackRatingMutation, SubmitFeedbackRatingMutationVariables>;
export const FxInfoDocument = new TypedDocumentString(`
    query FxInfo {
  fxInfo {
    displayCurrencies
    latestRateDate
    attribution
  }
}
    `) as unknown as TypedDocumentString<FxInfoQuery, FxInfoQueryVariables>;
export const ModerationLeafletsDocument = new TypedDocumentString(`
    query ModerationLeaflets($status: LeafletStatus, $first: Int, $offset: Int) {
  moderationLeaflets(status: $status, first: $first, offset: $offset) {
    totalCount
    items {
      ...LeafletSummaryFields
    }
  }
}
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
}`) as unknown as TypedDocumentString<ModerationLeafletsQuery, ModerationLeafletsQueryVariables>;
export const ModerationLeafletDocument = new TypedDocumentString(`
    query ModerationLeaflet($id: ID!) {
  moderationLeaflet(id: $id) {
    ...LeafletDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<ModerationLeafletQuery, ModerationLeafletQueryVariables>;
export const LeafletSettingsDocument = new TypedDocumentString(`
    query LeafletSettings {
  leafletSettings {
    bulkApproveMinConfidence
    maxFileMb
  }
}
    `) as unknown as TypedDocumentString<LeafletSettingsQuery, LeafletSettingsQueryVariables>;
export const UpdateLeafletHeaderDocument = new TypedDocumentString(`
    mutation UpdateLeafletHeader($id: ID!, $input: LeafletHeaderInput!) {
  updateLeafletHeader(id: $id, input: $input) {
    ...LeafletDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<UpdateLeafletHeaderMutation, UpdateLeafletHeaderMutationVariables>;
export const UpdateLeafletItemDocument = new TypedDocumentString(`
    mutation UpdateLeafletItem($id: ID!, $input: LeafletItemInput!) {
  updateLeafletItem(id: $id, input: $input) {
    ...LeafletItemFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<UpdateLeafletItemMutation, UpdateLeafletItemMutationVariables>;
export const AddLeafletItemDocument = new TypedDocumentString(`
    mutation AddLeafletItem($leafletId: ID!, $input: LeafletItemInput!) {
  addLeafletItem(leafletId: $leafletId, input: $input) {
    ...LeafletItemFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<AddLeafletItemMutation, AddLeafletItemMutationVariables>;
export const SetLeafletItemsStatusDocument = new TypedDocumentString(`
    mutation SetLeafletItemsStatus($ids: [ID!]!, $status: LeafletItemStatus!) {
  setLeafletItemsStatus(ids: $ids, status: $status) {
    ...LeafletItemFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<SetLeafletItemsStatusMutation, SetLeafletItemsStatusMutationVariables>;
export const ApproveLeafletDocument = new TypedDocumentString(`
    mutation ApproveLeaflet($id: ID!) {
  approveLeaflet(id: $id) {
    ...LeafletDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<ApproveLeafletMutation, ApproveLeafletMutationVariables>;
export const RejectLeafletDocument = new TypedDocumentString(`
    mutation RejectLeaflet($id: ID!, $reason: String!) {
  rejectLeaflet(id: $id, reason: $reason) {
    ...LeafletDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<RejectLeafletMutation, RejectLeafletMutationVariables>;
export const RequeueLeafletDocument = new TypedDocumentString(`
    mutation RequeueLeaflet($id: ID!) {
  requeueLeaflet(id: $id) {
    ...LeafletDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
}`) as unknown as TypedDocumentString<RequeueLeafletMutation, RequeueLeafletMutationVariables>;
export const WithdrawPriceAnnouncementDocument = new TypedDocumentString(`
    mutation WithdrawPriceAnnouncement($id: ID!, $reason: String!) {
  withdrawPriceAnnouncement(id: $id, reason: $reason)
}
    `) as unknown as TypedDocumentString<WithdrawPriceAnnouncementMutation, WithdrawPriceAnnouncementMutationVariables>;
export const LeafletProductSuggestionsDocument = new TypedDocumentString(`
    query LeafletProductSuggestions($name: String, $first: Int) {
  productSuggestions(name: $name, first: $first) {
    ...ProductSummaryFields
    netContentUom
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<LeafletProductSuggestionsQuery, LeafletProductSuggestionsQueryVariables>;
export const LeafletSourcesDocument = new TypedDocumentString(`
    query LeafletSources {
  leafletSources {
    ...LeafletSourceFields
  }
}
    fragment LeafletSourceFields on LeafletSource {
  id
  chain {
    id
    name
    chainType
    country
  }
  name
  fetchKind
  url
  linkPattern
  allowedHosts
  enabled
  checkIntervalHours
  lastCheckedAt
  lastError
  termsNote
}`) as unknown as TypedDocumentString<LeafletSourcesQuery, LeafletSourcesQueryVariables>;
export const CreateLeafletSourceDocument = new TypedDocumentString(`
    mutation CreateLeafletSource($input: LeafletSourceInput!) {
  createLeafletSource(input: $input) {
    ...LeafletSourceFields
  }
}
    fragment LeafletSourceFields on LeafletSource {
  id
  chain {
    id
    name
    chainType
    country
  }
  name
  fetchKind
  url
  linkPattern
  allowedHosts
  enabled
  checkIntervalHours
  lastCheckedAt
  lastError
  termsNote
}`) as unknown as TypedDocumentString<CreateLeafletSourceMutation, CreateLeafletSourceMutationVariables>;
export const UpdateLeafletSourceDocument = new TypedDocumentString(`
    mutation UpdateLeafletSource($id: ID!, $input: LeafletSourceInput!) {
  updateLeafletSource(id: $id, input: $input) {
    ...LeafletSourceFields
  }
}
    fragment LeafletSourceFields on LeafletSource {
  id
  chain {
    id
    name
    chainType
    country
  }
  name
  fetchKind
  url
  linkPattern
  allowedHosts
  enabled
  checkIntervalHours
  lastCheckedAt
  lastError
  termsNote
}`) as unknown as TypedDocumentString<UpdateLeafletSourceMutation, UpdateLeafletSourceMutationVariables>;
export const DeleteLeafletSourceDocument = new TypedDocumentString(`
    mutation DeleteLeafletSource($id: ID!) {
  deleteLeafletSource(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteLeafletSourceMutation, DeleteLeafletSourceMutationVariables>;
export const CheckLeafletSourceNowDocument = new TypedDocumentString(`
    mutation CheckLeafletSourceNow($id: ID!) {
  checkLeafletSourceNow(id: $id) {
    ...LeafletSourceFields
  }
}
    fragment LeafletSourceFields on LeafletSource {
  id
  chain {
    id
    name
    chainType
    country
  }
  name
  fetchKind
  url
  linkPattern
  allowedHosts
  enabled
  checkIntervalHours
  lastCheckedAt
  lastError
  termsNote
}`) as unknown as TypedDocumentString<CheckLeafletSourceNowMutation, CheckLeafletSourceNowMutationVariables>;
export const UpdatePhotoDocument = new TypedDocumentString(`
    mutation UpdatePhoto($id: ID!, $caption: String, $sortOrder: Int, $kind: PhotoKind, $lang: String) {
  updatePhoto(
    id: $id
    caption: $caption
    sortOrder: $sortOrder
    kind: $kind
    lang: $lang
  ) {
    ...PhotoFields
  }
}
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}`) as unknown as TypedDocumentString<UpdatePhotoMutation, UpdatePhotoMutationVariables>;
export const DeletePhotoDocument = new TypedDocumentString(`
    mutation DeletePhoto($id: ID!) {
  deletePhoto(id: $id)
}
    `) as unknown as TypedDocumentString<DeletePhotoMutation, DeletePhotoMutationVariables>;
export const FlagPhotoDocument = new TypedDocumentString(`
    mutation FlagPhoto($recordId: ID!, $reason: String) {
  flagRecord(recordType: PHOTO, recordId: $recordId, reason: $reason) {
    flagCount
    hidden
  }
}
    `) as unknown as TypedDocumentString<FlagPhotoMutation, FlagPhotoMutationVariables>;
export const FlaggedRecordsDocument = new TypedDocumentString(`
    query FlaggedRecords($recordType: RecordType, $first: Int, $offset: Int) {
  flaggedRecords(recordType: $recordType, first: $first, offset: $offset) {
    totalCount
    items {
      recordType
      recordId
      flagCount
      firstFlaggedAt
      lastFlaggedAt
      reasons
      hidden
      authorPublicUid
      authorHandle
      product {
        ...ProductSummaryFields
      }
      store {
        ...StoreFields
      }
      photo {
        ...PhotoFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<FlaggedRecordsQuery, FlaggedRecordsQueryVariables>;
export const ResolveFlagsDocument = new TypedDocumentString(`
    mutation ResolveFlags($recordType: RecordType!, $recordId: ID!, $resolution: FlagResolution!) {
  resolveFlags(
    recordType: $recordType
    recordId: $recordId
    resolution: $resolution
  )
}
    `) as unknown as TypedDocumentString<ResolveFlagsMutation, ResolveFlagsMutationVariables>;
export const DuplicateCandidatesDocument = new TypedDocumentString(`
    query DuplicateCandidates($first: Int, $offset: Int) {
  duplicateCandidates(first: $first, offset: $offset) {
    totalCount
    items {
      score
      left {
        ...ProductSummaryFields
      }
      right {
        ...ProductSummaryFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<DuplicateCandidatesQuery, DuplicateCandidatesQueryVariables>;
export const RenameGenericProductDocument = new TypedDocumentString(`
    mutation RenameGenericProduct($productId: ID!, $name: String!) {
  renameGenericProduct(productId: $productId, name: $name) {
    ...ProductSummaryFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<RenameGenericProductMutation, RenameGenericProductMutationVariables>;
export const MergeProductsDocument = new TypedDocumentString(`
    mutation MergeProducts($sourceId: ID!, $targetId: ID!) {
  mergeProducts(sourceId: $sourceId, targetId: $targetId) {
    ...ProductSummaryFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<MergeProductsMutation, MergeProductsMutationVariables>;
export const ModerationObservationsDocument = new TypedDocumentString(`
    query ModerationObservations($productId: ID, $storeId: ID, $first: Int, $offset: Int) {
  moderationObservations(
    productId: $productId
    storeId: $storeId
    first: $first
    offset: $offset
  ) {
    totalCount
    items {
      authorPublicUid
      authorHandle
      productPublication {
        ...PublicationStatusFields
      }
      observation {
        id
        priceAmount
        currency
        priceKind
        unitPrice
        observedAt
        status
        product {
          ...ProductSummaryFields
        }
        store {
          ...StoreFields
        }
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}`) as unknown as TypedDocumentString<ModerationObservationsQuery, ModerationObservationsQueryVariables>;
export const SetObservationRejectedDocument = new TypedDocumentString(`
    mutation SetObservationRejected($id: ID!, $rejected: Boolean!, $reason: String) {
  setObservationRejected(id: $id, rejected: $rejected, reason: $reason) {
    id
    status
  }
}
    `) as unknown as TypedDocumentString<SetObservationRejectedMutation, SetObservationRejectedMutationVariables>;
export const SetUserSuspendedDocument = new TypedDocumentString(`
    mutation SetUserSuspended($publicUid: ID!, $suspended: Boolean!, $reason: String) {
  setUserSuspended(publicUid: $publicUid, suspended: $suspended, reason: $reason)
}
    `) as unknown as TypedDocumentString<SetUserSuspendedMutation, SetUserSuspendedMutationVariables>;
export const ModerationNoticesDocument = new TypedDocumentString(`
    query ModerationNotices($status: NoticeStatus, $first: Int, $offset: Int, $withSuggestedLinks: Boolean) {
  moderationNotices(
    status: $status
    first: $first
    offset: $offset
    withSuggestedLinks: $withSuggestedLinks
  ) {
    totalCount
    items {
      ...ModerationNoticeFields
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}`) as unknown as TypedDocumentString<ModerationNoticesQuery, ModerationNoticesQueryVariables>;
export const NoticeDefaultValidUntilDocument = new TypedDocumentString(`
    query NoticeDefaultValidUntil($kind: NoticeKind!, $validFrom: Date) {
  noticeDefaultValidUntil(kind: $kind, validFrom: $validFrom)
}
    `) as unknown as TypedDocumentString<NoticeDefaultValidUntilQuery, NoticeDefaultValidUntilQueryVariables>;
export const SaveNoticeDocument = new TypedDocumentString(`
    mutation SaveNotice($input: NoticeInput!) {
  saveNotice(input: $input) {
    ...ModerationNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}`) as unknown as TypedDocumentString<SaveNoticeMutation, SaveNoticeMutationVariables>;
export const PublishNoticeDocument = new TypedDocumentString(`
    mutation PublishNotice($id: ID!) {
  publishNotice(id: $id) {
    ...ModerationNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}`) as unknown as TypedDocumentString<PublishNoticeMutation, PublishNoticeMutationVariables>;
export const RejectNoticeDocument = new TypedDocumentString(`
    mutation RejectNotice($id: ID!) {
  rejectNotice(id: $id) {
    ...ModerationNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}`) as unknown as TypedDocumentString<RejectNoticeMutation, RejectNoticeMutationVariables>;
export const WithdrawNoticeDocument = new TypedDocumentString(`
    mutation WithdrawNotice($id: ID!, $reason: String!) {
  withdrawNotice(id: $id, reason: $reason) {
    ...ModerationNoticeFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment ModerationNoticeFields on ModerationNotice {
  id
  kind
  sentiment
  severity
  status
  origin
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  sourcePublishedAt
  country
  category {
    id
    name
  }
  official
  autoPublished
  translations {
    lang
    title
    body
    machineTranslated
  }
  validFrom
  validUntil
  moderatorNote
  createdAt
  updatedAt
  publishedAt
  withdrawnAt
  withdrawReason
  links {
    id
    status
    confidence
    reason
    matchMethod
    lotText
    chain {
      id
      name
      chainType
      country
    }
    product {
      ...ProductSummaryFields
      gtin
      netContentUom
    }
  }
}`) as unknown as TypedDocumentString<WithdrawNoticeMutation, WithdrawNoticeMutationVariables>;
export const MyProductsDocument = new TypedDocumentString(`
    query MyProducts($first: Int, $offset: Int) {
  myProducts(first: $first, offset: $offset) {
    totalCount
    items {
      createdAt
      publication {
        ...PublicationStatusFields
      }
      product {
        ...ProductSummaryFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}`) as unknown as TypedDocumentString<MyProductsQuery, MyProductsQueryVariables>;
export const MyStoresDocument = new TypedDocumentString(`
    query MyStores($first: Int, $offset: Int) {
  myStores(first: $first, offset: $offset) {
    totalCount
    items {
      createdAt
      publication {
        ...PublicationStatusFields
      }
      store {
        ...StoreFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}`) as unknown as TypedDocumentString<MyStoresQuery, MyStoresQueryVariables>;
export const MyObservationsDocument = new TypedDocumentString(`
    query MyObservations($first: Int, $offset: Int) {
  myObservations(first: $first, offset: $offset) {
    totalCount
    items {
      priceKind
      priceAmount
      unitPrice
      currency
      promoValidFrom
      promoValidTo
      observedAt
      createdAt
      converted {
        ...ConvertedPriceFields
      }
      publication {
        ...PublicationStatusFields
      }
      product {
        ...ProductSummaryFields
      }
      store {
        ...StoreFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}`) as unknown as TypedDocumentString<MyObservationsQuery, MyObservationsQueryVariables>;
export const MyEditsDocument = new TypedDocumentString(`
    query MyEdits($first: Int, $offset: Int) {
  myEdits(first: $first, offset: $offset) {
    totalCount
    items {
      recordType
      updatedAt
      changedFields
      publication {
        ...PublicationStatusFields
      }
      product {
        ...ProductSummaryFields
      }
      store {
        ...StoreFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment PublicationStatusFields on PublicationStatus {
  state
  confirmationsReceived
  confirmationsRequired
  verified
}`) as unknown as TypedDocumentString<MyEditsQuery, MyEditsQueryVariables>;
export const MyReviewsDocument = new TypedDocumentString(`
    query MyReviews($first: Int, $offset: Int) {
  myReviews(first: $first, offset: $offset) {
    totalCount
    items {
      stars
      text
      createdAt
      updatedAt
      hidden
      product {
        ...ProductSummaryFields
      }
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<MyReviewsQuery, MyReviewsQueryVariables>;
export const ProductNoticesDocument = new TypedDocumentString(`
    query ProductNotices($kind: NoticeKind, $sentiment: NoticeSentiment, $countries: [String!], $categories: [String!], $first: Int, $offset: Int) {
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
    fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
}`) as unknown as TypedDocumentString<ProductNoticesQuery, ProductNoticesQueryVariables>;
export const MyNoticeMatchesDocument = new TypedDocumentString(`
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
    fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
}`) as unknown as TypedDocumentString<MyNoticeMatchesQuery, MyNoticeMatchesQueryVariables>;
export const NewNoticeMatchesDocument = new TypedDocumentString(`
    query NewNoticeMatches($since: DateTime, $categories: [String!]) {
  myNoticeMatches(since: $since, categories: $categories) {
    matchedAt
    notice {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<NewNoticeMatchesQuery, NewNoticeMatchesQueryVariables>;
export const NoticesForProductDocument = new TypedDocumentString(`
    query NoticesForProduct($id: ID!) {
  product(id: $id) {
    id
    name
    notices {
      ...ProductNoticeFields
    }
  }
}
    fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
}`) as unknown as TypedDocumentString<NoticesForProductQuery, NoticesForProductQueryVariables>;
export const SearchProductsDocument = new TypedDocumentString(`
    query SearchProducts($query: String!, $storeId: ID, $city: String, $categoryId: ID, $country: String, $sort: ProductSort, $first: Int, $offset: Int) {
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
fragment SearchItemFields on ProductSearchItem {
  product {
    ...ProductSummaryFields
  }
  observationCount
  bestPrice
  bestUnitPrice
  currency
  bestPriceObservations
  lastObservedAt
  qualityAverage
  qualityCount
  converted {
    ...ConvertedPriceFields
  }
  convertedUnit {
    ...ConvertedPriceFields
  }
  cheapestStore {
    ...StoreFields
  }
}`) as unknown as TypedDocumentString<SearchProductsQuery, SearchProductsQueryVariables>;
export const SearchFacetsDocument = new TypedDocumentString(`
    query SearchFacets($country: String) {
  searchFacets(country: $country) {
    cities
    stores {
      ...StoreFields
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<SearchFacetsQuery, SearchFacetsQueryVariables>;
export const ProductDocument = new TypedDocumentString(`
    query Product($id: ID!) {
  product(id: $id) {
    ...ProductDetailFields
    announcements {
      ...PriceAnnouncementFields
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
fragment PriceAnnouncementFields on PriceAnnouncement {
  id
  chain {
    id
    name
    country
  }
  priceAmount
  currency
  priceKind
  quantityBasis
  multibuyQty
  multibuyTotal
  regularPrice
  unitPrice
  converted {
    ...ConvertedPriceFields
  }
  validFrom
  validTo
}
fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<ProductQuery, ProductQueryVariables>;
export const ProductLookupByCodeDocument = new TypedDocumentString(`
    query ProductLookupByCode($code: String!) {
  productLookupByCode(code: $code) {
    status
    product {
      ...ProductDetailFields
    }
    candidate {
      code
      name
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<ProductLookupByCodeQuery, ProductLookupByCodeQueryVariables>;
export const ProductSuggestionsDocument = new TypedDocumentString(`
    query ProductSuggestions($name: String, $storeId: ID, $first: Int) {
  productSuggestions(name: $name, storeId: $storeId, first: $first) {
    ...ProductSummaryFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<ProductSuggestionsQuery, ProductSuggestionsQueryVariables>;
export const CategoriesDocument = new TypedDocumentString(`
    query Categories {
  categories {
    id
    name
    slug
    path
    sortOrder
  }
}
    `) as unknown as TypedDocumentString<CategoriesQuery, CategoriesQueryVariables>;
export const CreateProductDocument = new TypedDocumentString(`
    mutation CreateProduct($input: CreateProductInput!) {
  createProduct(input: $input) {
    ...ProductDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<CreateProductMutation, CreateProductMutationVariables>;
export const CreateProductFromOffDocument = new TypedDocumentString(`
    mutation CreateProductFromOff($input: CreateProductFromOffInput!) {
  createProductFromOff(input: $input) {
    ...ProductDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<CreateProductFromOffMutation, CreateProductFromOffMutationVariables>;
export const UpdateProductDocument = new TypedDocumentString(`
    mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {
  updateProduct(id: $id, input: $input) {
    ...ProductDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ConvertedPriceFields on ConvertedPrice {
  amount
  currency
  rateDate
}
fragment PriceCurrentFields on PriceCurrent {
  store {
    ...StoreFields
  }
  priceKind
  unitPrice
  priceAmount
  currency
  nObs
  nEff
  lastObservedAt
  confidence
  converted {
    ...ConvertedPriceFields
  }
  promoValidTo
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductFields on Product {
  id
  name
  nameLang
  catalogSource
  catalogAttribution
  externalImage {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  netContentUom
  netContentBase
  piecesInPack
  isVariableWeight
  status
  isGeneric
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  noticeBadge {
    sentiment
    severity
  }
  prices {
    ...PriceCurrentFields
  }
}
fragment ProductDetailFields on Product {
  ...ProductFields
  gtin
  names {
    lang
    name
    source
    editedByMe
  }
  externalImages {
    url
    thumbnailUrl
    kind
    lang
    attribution
  }
  stats {
    observationCount
    storeCount
    lastObservedAt
    bestPrice
    bestUnitPrice
    bestPriceCurrency
    bestPriceConverted {
      ...ConvertedPriceFields
    }
    cheapestStore {
      ...StoreFields
    }
  }
  quality {
    average
    count
  }
  myQualityRating
  reviewCount
  myReviewText
  externalLinks {
    kind
    label
    url
    attribution
  }
  myPrices {
    store {
      ...StoreFields
    }
    priceKind
    priceAmount
    unitPrice
    currency
    observedAt
    converted {
      ...ConvertedPriceFields
    }
    promoValidFrom
    promoValidTo
  }
  photos {
    ...PhotoFields
  }
  storeLabels {
    label
    chainName
    storeName
    lastSeenAt
  }
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<UpdateProductMutation, UpdateProductMutationVariables>;
export const RematchReceiptItemDocument = new TypedDocumentString(`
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
    `) as unknown as TypedDocumentString<RematchReceiptItemMutation, RematchReceiptItemMutationVariables>;
export const FlagProductDocument = new TypedDocumentString(`
    mutation FlagProduct($recordId: ID!, $reason: String) {
  flagRecord(recordType: PRODUCT, recordId: $recordId, reason: $reason) {
    flagCount
    hidden
  }
}
    `) as unknown as TypedDocumentString<FlagProductMutation, FlagProductMutationVariables>;
export const FlagReviewDocument = new TypedDocumentString(`
    mutation FlagReview($recordId: ID!, $reason: String) {
  flagRecord(recordType: REVIEW, recordId: $recordId, reason: $reason) {
    flagCount
    hidden
  }
}
    `) as unknown as TypedDocumentString<FlagReviewMutation, FlagReviewMutationVariables>;
export const PriceHistoryDocument = new TypedDocumentString(`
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<PriceHistoryQuery, PriceHistoryQueryVariables>;
export const RateProductDocument = new TypedDocumentString(`
    mutation RateProduct($productId: ID!, $stars: Int!) {
  rateProduct(productId: $productId, stars: $stars) {
    average
    count
  }
}
    `) as unknown as TypedDocumentString<RateProductMutation, RateProductMutationVariables>;
export const ProductReviewsDocument = new TypedDocumentString(`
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
    fragment ProductReviewFields on ProductReview {
  id
  stars
  text
  authorPublicUid
  authorName
  createdAt
  updatedAt
  mine
}`) as unknown as TypedDocumentString<ProductReviewsQuery, ProductReviewsQueryVariables>;
export const SaveProductReviewTextDocument = new TypedDocumentString(`
    mutation SaveProductReviewText($productId: ID!, $text: String!) {
  saveProductReviewText(productId: $productId, text: $text) {
    stars
    text
    updatedAt
  }
}
    `) as unknown as TypedDocumentString<SaveProductReviewTextMutation, SaveProductReviewTextMutationVariables>;
export const DeleteProductReviewTextDocument = new TypedDocumentString(`
    mutation DeleteProductReviewText($productId: ID!) {
  deleteProductReviewText(productId: $productId) {
    stars
    text
    updatedAt
  }
}
    `) as unknown as TypedDocumentString<DeleteProductReviewTextMutation, DeleteProductReviewTextMutationVariables>;
export const SubmitObservationsDocument = new TypedDocumentString(`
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
    `) as unknown as TypedDocumentString<SubmitObservationsMutation, SubmitObservationsMutationVariables>;
export const ReceiptSummaryDocument = new TypedDocumentString(`
    query ReceiptSummary {
  receiptSummary {
    unseenCount
    consentVersion
  }
}
    `) as unknown as TypedDocumentString<ReceiptSummaryQuery, ReceiptSummaryQueryVariables>;
export const MyReceiptsDocument = new TypedDocumentString(`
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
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
}`) as unknown as TypedDocumentString<MyReceiptsQuery, MyReceiptsQueryVariables>;
export const ReceiptDocument = new TypedDocumentString(`
    query Receipt($id: ID!, $country: String) {
  receipt(id: $id) {
    ...ReceiptDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}
fragment ReceiptDetailFields on Receipt {
  ...ReceiptListFields
  storeAddressRaw
  storeIcoRaw
  storeCountryRaw
  printedCurrency
  storeCurrency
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
}`) as unknown as TypedDocumentString<ReceiptQuery, ReceiptQueryVariables>;
export const ReceiptLineSuggestionsDocument = new TypedDocumentString(`
    query ReceiptLineSuggestions($lineId: ID!, $query: String, $first: Int) {
  receiptLineSuggestions(lineId: $lineId, query: $query, first: $first) {
    ...ProductSummaryFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}`) as unknown as TypedDocumentString<ReceiptLineSuggestionsQuery, ReceiptLineSuggestionsQueryVariables>;
export const ReceiptLineProductDefaultsDocument = new TypedDocumentString(`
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
    `) as unknown as TypedDocumentString<ReceiptLineProductDefaultsQuery, ReceiptLineProductDefaultsQueryVariables>;
export const SubmitElectronicReceiptDocument = new TypedDocumentString(`
    mutation SubmitElectronicReceipt($input: ElectronicReceiptInput!) {
  submitElectronicReceipt(input: $input) {
    id
  }
}
    `) as unknown as TypedDocumentString<SubmitElectronicReceiptMutation, SubmitElectronicReceiptMutationVariables>;
export const UpdateReceiptHeaderDocument = new TypedDocumentString(`
    mutation UpdateReceiptHeader($id: ID!, $storeId: ID, $purchasedAt: DateTime, $country: String) {
  updateReceiptHeader(id: $id, storeId: $storeId, purchasedAt: $purchasedAt) {
    ...ReceiptDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}
fragment ReceiptDetailFields on Receipt {
  ...ReceiptListFields
  storeAddressRaw
  storeIcoRaw
  storeCountryRaw
  printedCurrency
  storeCurrency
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
}`) as unknown as TypedDocumentString<UpdateReceiptHeaderMutation, UpdateReceiptHeaderMutationVariables>;
export const SetReceiptLoyaltyCardDocument = new TypedDocumentString(`
    mutation SetReceiptLoyaltyCard($id: ID!, $used: Boolean, $country: String) {
  setReceiptLoyaltyCard(id: $id, used: $used) {
    ...ReceiptDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}
fragment ReceiptDetailFields on Receipt {
  ...ReceiptListFields
  storeAddressRaw
  storeIcoRaw
  storeCountryRaw
  printedCurrency
  storeCurrency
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
}`) as unknown as TypedDocumentString<SetReceiptLoyaltyCardMutation, SetReceiptLoyaltyCardMutationVariables>;
export const MatchReceiptLineDocument = new TypedDocumentString(`
    mutation MatchReceiptLine($lineId: ID!, $productId: ID!, $newProduct: Boolean) {
  matchReceiptLine(
    lineId: $lineId
    productId: $productId
    newProduct: $newProduct
  ) {
    ...ReceiptLineFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<MatchReceiptLineMutation, MatchReceiptLineMutationVariables>;
export const IgnoreReceiptLineDocument = new TypedDocumentString(`
    mutation IgnoreReceiptLine($lineId: ID!) {
  ignoreReceiptLine(lineId: $lineId) {
    ...ReceiptLineFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<IgnoreReceiptLineMutation, IgnoreReceiptLineMutationVariables>;
export const UnmatchReceiptLineDocument = new TypedDocumentString(`
    mutation UnmatchReceiptLine($lineId: ID!) {
  unmatchReceiptLine(lineId: $lineId) {
    ...ReceiptLineFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}`) as unknown as TypedDocumentString<UnmatchReceiptLineMutation, UnmatchReceiptLineMutationVariables>;
export const ConfirmReceiptLinesDocument = new TypedDocumentString(`
    mutation ConfirmReceiptLines($receiptId: ID!, $lineIds: [ID!]!, $publishUnmatched: Boolean, $country: String) {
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
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment ProductNoticeFields on ProductNotice {
  id
  kind
  sentiment
  severity
  lang
  title
  body
  sourceUrl
  sourceName
  sourceLang
  country
  official
  sourcePublishedAt
  validFrom
  validUntil
  publishedAt
  links {
    id
    lotText
    hasProduct
    chain {
      id
      name
      country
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
fragment ProductSummaryFields on Product {
  id
  name
  nameLang
  brand {
    id
    name
    slug
  }
  category {
    id
    name
    slug
    path
  }
  unitBase
  netContentValue
  isVariableWeight
  isGeneric
  status
  catalogScope
  createdVia
  scopeChain {
    id
    name
    chainType
  }
  scopeStore {
    ...StoreFields
  }
  verified
  editedByMe
  photos {
    id
    thumbnailUrl
  }
  externalImage {
    thumbnailUrl
    attribution
  }
  noticeBadge {
    sentiment
    severity
  }
}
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
  discountPriceKind
  status
  matchSource
  product {
    ...ProductSummaryFields
  }
  observationId
  confirmed
  skipReason
  nonProduct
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
  notices {
    ...ProductNoticeFields
  }
}
fragment ReceiptDetailFields on Receipt {
  ...ReceiptListFields
  storeAddressRaw
  storeIcoRaw
  storeCountryRaw
  printedCurrency
  storeCurrency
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
}`) as unknown as TypedDocumentString<ConfirmReceiptLinesMutation, ConfirmReceiptLinesMutationVariables>;
export const MarkReceiptSeenDocument = new TypedDocumentString(`
    mutation MarkReceiptSeen($id: ID!) {
  markReceiptSeen(id: $id) {
    id
    unseen
  }
}
    `) as unknown as TypedDocumentString<MarkReceiptSeenMutation, MarkReceiptSeenMutationVariables>;
export const DeleteReceiptDocument = new TypedDocumentString(`
    mutation DeleteReceipt($id: ID!) {
  deleteReceipt(id: $id)
}
    `) as unknown as TypedDocumentString<DeleteReceiptMutation, DeleteReceiptMutationVariables>;
export const NearbyStoresDocument = new TypedDocumentString(`
    query NearbyStores($lat: Float!, $lon: Float!, $radiusKm: Float) {
  nearbyStores(lat: $lat, lon: $lon, radiusKm: $radiusKm) {
    ...StoreFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<NearbyStoresQuery, NearbyStoresQueryVariables>;
export const SearchStoresDocument = new TypedDocumentString(`
    query SearchStores($query: String, $city: String, $first: Int) {
  searchStores(query: $query, city: $city, first: $first) {
    totalCount
    hasMore
    items {
      ...StoreFields
    }
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<SearchStoresQuery, SearchStoresQueryVariables>;
export const StoreDocument = new TypedDocumentString(`
    query Store($id: ID!) {
  store(id: $id) {
    ...StoreDetailFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}
fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment StoreDetailFields on Store {
  ...StoreFields
  photos {
    ...PhotoFields
  }
}`) as unknown as TypedDocumentString<StoreQuery, StoreQueryVariables>;
export const CreateStoreDocument = new TypedDocumentString(`
    mutation CreateStore($input: CreateStoreInput!) {
  createStore(input: $input) {
    ...StoreFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<CreateStoreMutation, CreateStoreMutationVariables>;
export const UpdateStoreDocument = new TypedDocumentString(`
    mutation UpdateStore($id: ID!, $input: UpdateStoreInput!) {
  updateStore(id: $id, input: $input) {
    ...StoreFields
  }
}
    fragment StoreFields on Store {
  id
  name
  street
  city
  postalCode
  country
  lat
  lon
  geoSource
  ico
  url
  chain {
    id
    name
    chainType
    country
  }
  verified
  editedByMe
  pendingConfirmation
}`) as unknown as TypedDocumentString<UpdateStoreMutation, UpdateStoreMutationVariables>;
export const FlagStoreDocument = new TypedDocumentString(`
    mutation FlagStore($recordId: ID!, $reason: String) {
  flagRecord(recordType: STORE, recordId: $recordId, reason: $reason) {
    flagCount
    hidden
  }
}
    `) as unknown as TypedDocumentString<FlagStoreMutation, FlagStoreMutationVariables>;
export const OsmStoresAtAddressDocument = new TypedDocumentString(`
    query OsmStoresAtAddress($name: String, $street: String, $city: String!, $postalCode: String, $country: String, $searchOtherCountries: Boolean) {
  osmStoresAtAddress(
    name: $name
    street: $street
    city: $city
    postalCode: $postalCode
    country: $country
    searchOtherCountries: $searchOtherCountries
  ) {
    status
    attribution
    candidates {
      name
      street
      city
      postalCode
      country
      lat
      lon
      osmRef
      brand
    }
  }
}
    `) as unknown as TypedDocumentString<OsmStoresAtAddressQuery, OsmStoresAtAddressQueryVariables>;
export const GeocodeAddressDocument = new TypedDocumentString(`
    query GeocodeAddress($street: String, $city: String!, $postalCode: String, $country: String, $searchOtherCountries: Boolean) {
  geocodeAddress(
    street: $street
    city: $city
    postalCode: $postalCode
    country: $country
    searchOtherCountries: $searchOtherCountries
  ) {
    status
    attribution
    candidates {
      lat
      lon
      displayName
      osmRef
      country
    }
    areas {
      lat
      lon
      displayName
      osmRef
      country
    }
  }
}
    `) as unknown as TypedDocumentString<GeocodeAddressQuery, GeocodeAddressQueryVariables>;
export const ReverseGeocodeDocument = new TypedDocumentString(`
    query ReverseGeocode($lat: Float!, $lon: Float!) {
  reverseGeocode(lat: $lat, lon: $lon) {
    status
    street
    city
    postalCode
    country
    osmRef
    attribution
  }
}
    `) as unknown as TypedDocumentString<ReverseGeocodeQuery, ReverseGeocodeQueryVariables>;
export const ChainsDocument = new TypedDocumentString(`
    query Chains($query: String, $country: String, $first: Int) {
  chains(query: $query, country: $country, first: $first) {
    id
    name
    chainType
    country
    aliases
  }
}
    `) as unknown as TypedDocumentString<ChainsQuery, ChainsQueryVariables>;
export const CompanyByIcoDocument = new TypedDocumentString(`
    query CompanyByIco($ico: String!) {
  companyByIco(ico: $ico) {
    ico
    name
    street
    city
    postalCode
  }
}
    `) as unknown as TypedDocumentString<CompanyByIcoQuery, CompanyByIcoQueryVariables>;
export const MeDocument = new TypedDocumentString(`
    query Me {
  me {
    publicHandle
    displayName
    createdAt
    trusted
    moderator
    admin
    locale
    country
    profile {
      ...ProfileFields
    }
  }
}
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ProfileFields on Profile {
  firstName
  lastName
  phone
  contactEmail
  loginEmail
  visibility
  visibleFields {
    field
    audience
  }
  avatar {
    ...PhotoFields
  }
}`) as unknown as TypedDocumentString<MeQuery, MeQueryVariables>;
export const SetLocaleDocument = new TypedDocumentString(`
    mutation SetLocale($locale: String!, $country: String, $initialCountry: String) {
  setLocale(locale: $locale, country: $country, initialCountry: $initialCountry) {
    country
  }
}
    `) as unknown as TypedDocumentString<SetLocaleMutation, SetLocaleMutationVariables>;
export const UpdateProfileDocument = new TypedDocumentString(`
    mutation UpdateProfile($input: UpdateProfileInput!) {
  updateProfile(input: $input) {
    publicHandle
    displayName
    profile {
      ...ProfileFields
    }
  }
}
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ProfileFields on Profile {
  firstName
  lastName
  phone
  contactEmail
  loginEmail
  visibility
  visibleFields {
    field
    audience
  }
  avatar {
    ...PhotoFields
  }
}`) as unknown as TypedDocumentString<UpdateProfileMutation, UpdateProfileMutationVariables>;
export const DeleteAvatarDocument = new TypedDocumentString(`
    mutation DeleteAvatar {
  deleteAvatar {
    publicHandle
    displayName
    profile {
      ...ProfileFields
    }
  }
}
    fragment PhotoFields on Photo {
  id
  url
  thumbnailUrl
  width
  height
  caption
  mine
  hidden
  attribution
  kind
  lang
}
fragment ProfileFields on Profile {
  firstName
  lastName
  phone
  contactEmail
  loginEmail
  visibility
  visibleFields {
    field
    audience
  }
  avatar {
    ...PhotoFields
  }
}`) as unknown as TypedDocumentString<DeleteAvatarMutation, DeleteAvatarMutationVariables>;