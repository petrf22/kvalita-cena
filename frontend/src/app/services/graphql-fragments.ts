import { graphql } from '../models/generated';

/**
 * Sdílené fragmenty polí přes všechny GraphQL služby — dřív byly `STORE_FIELDS`/`PHOTO_FIELDS`
 * duplicitně v `product-service.ts` i `store-service.ts`, teď existují jen tady. Codegen
 * (`npm run codegen`, viz `codegen.ts`) z nich generuje typy `StoreFieldsFragment` apod.
 * použité v `models/catalog.ts`.
 */

/** Pole obchodu bez fotek — pro řádky cen, výsledky hledání, geokódování, nearbyStores atd. */
export const storeFieldsFragment = graphql(`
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
`);

export const photoFieldsFragment = graphql(`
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
`);

/**
 * Profil přihlášeného uživatele (docs/soukromi.md, "Profil uživatele a viditelnost") — vždy
 * plný pohled vlastníka, `Viewer.profile` se nikdy nefiltruje podle `visibility`.
 */
export const profileFieldsFragment = graphql(`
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
`);

/**
 * Navíc oproti StoreFields — jen pro detail stránky obchodu, ať se fotky netahají všude, kde
 * se Store objeví (řádky cen, výsledky hledání, ...), stejný vzor jako u produktu.
 */
export const storeDetailFieldsFragment = graphql(`
  fragment StoreDetailFields on Store {
    ...StoreFields
    photos {
      ...PhotoFields
    }
  }
`);

/**
 * Přepočet do zobrazovací měny kurzem ČNB (docs/lokalizace.md, "Kurzovní lístek a zobrazovací
 * měna") — null vždy, když se nepřepočítalo (X-Display-Currency nedorazila, rovná se původní
 * měně, nebo pro daný den kurz neznáme). `displayCurrencyInterceptor` posílá hlavičku, appka
 * pak zobrazí `converted` místo originálu, když je vyplněný.
 */
export const convertedPriceFieldsFragment = graphql(`
  fragment ConvertedPriceFields on ConvertedPrice {
    amount
    currency
    rateDate
  }
`);

export const priceCurrentFieldsFragment = graphql(`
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
`);

/**
 * Veřejné upozornění ke zboží (docs/upozorneni.md) — zveřejněné, v době platnosti, jen potvrzené
 * vazby. Zboží ve vazbě nese jen to, co potřebuje odkaz s miniaturou (seznam `/notices`) a výběr
 * vazeb pro konkrétní zboží (`shared/notice-display.ts`); `noticeBadge` záměrně ne — u zboží
 * uvnitř upozornění by ikonka jen opakovala samotné upozornění.
 */
export const productNoticeFieldsFragment = graphql(`
  fragment ProductNoticeFields on ProductNotice {
    id
    kind
    sentiment
    severity
    # Jazyk vráceného shrnutí — server vrací překlad do jazyka appky, pokud existuje; jinak
    # se u textu ukáže, v jakém jazyce je.
    lang
    title
    body
    sourceUrl
    sourceName
    # Jazyk originální stránky zdroje — v jiném jazyce appky karta nabídne překlad prohlížečem.
    sourceLang
    # Země zdroje (ISO kód, EU = celoevropský zdroj) a úřední zdroj — úřední nález se
    # zveřejňuje sám, takže patička karty nesmí tvrdit, že ho zveřejnil moderátor.
    country
    official
    sourcePublishedAt
    validFrom
    validUntil
    publishedAt
    links {
      id
      # Šarže / datum minimální trvanlivosti přesně podle zdroje; null = celé zboží.
      lotText
      # Vazba na zboží, i když ho čtenář nevidí (product pak null) — „jen řetězec" je bez něj.
      hasProduct
      # Vazba s řetězcem = týká se jen jeho prodejen.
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
`);

export const productFieldsFragment = graphql(`
  fragment ProductFields on Product {
    id
    name
    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.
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
    # RECEIPT = „zboží z účtenky" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat
    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).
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
    # Stejné pole jako v ProductSummaryFields — detail se místy předává jako souhrn (výsledek
    # lookupByCode v nabídce párování), a ten ikonku upozornění nese vždy.
    noticeBadge {
      sentiment
      severity
    }
    prices {
      ...PriceCurrentFields
    }
  }
`);

/**
 * Akce z akčního letáku u zboží (docs/letaky.md) — oznámení řetězce, ne cena z regálu: do
 * tabulky cen ani grafu nevstupuje. `converted` je přepočet `unitPrice` do zobrazovací měny.
 */
export const priceAnnouncementFieldsFragment = graphql(`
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
`);

/** Navíc oproti ProductFields — jen pro detail, aby hledání netahalo zbytečně moc. */
export const productDetailFieldsFragment = graphql(`
  fragment ProductDetailFields on Product {
    ...ProductFields
    gtin
    names {
      lang
      name
      source
      editedByMe
    }
    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,
    # takže bez jazyka je k ničemu (docs/lokalizace.md).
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
    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,
    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách" (product-detail/receipt-labels).
    storeLabels {
      label
      chainName
      storeName
      lastSeenAt
    }
    # Aktivní upozornění (stažení z prodeje, nález úřadu, test, ocenění) — pořadí určuje server:
    # HIGH, negativní, nejnovější. Karty nad cenami na detailu, výrazné upozornění u skenu EANu.
    notices {
      ...ProductNoticeFields
    }
  }
`);

export const productSummaryFieldsFragment = graphql(`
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
    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by
    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).
    unitBase
    netContentValue
    isVariableWeight
    isGeneric
    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —
    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, "Zboží bez čárového kódu").
    status
    catalogScope
    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).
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
    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek
    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita
    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.
    photos {
      id
      thumbnailUrl
    }
    externalImage {
      thumbnailUrl
      attribution
    }
    # Ikonka u miniatury (shared/notice-badge.ts) — nejzávažnější aktivní upozornění, null = žádné.
    # Jen sentiment a závažnost; text upozornění se tahá až tam, kde se čte (detail, sken EANu).
    noticeBadge {
      sentiment
      severity
    }
  }
`);

/**
 * Kdy se vlastní záznam propaguje globálně (docs/datovy-model.md, "Uživatelská vrstva nad
 * globálními daty") — jeden fragment pro všechny čtyři sekce "Moje příspěvky", ať klient
 * neumí ukázat protichůdný text na dvou různých obrazovkách.
 */
export const publicationStatusFieldsFragment = graphql(`
  fragment PublicationStatusFields on PublicationStatus {
    state
    confirmationsReceived
    confirmationsRequired
    verified
  }
`);

/** Jedna recenze pod zbožím (docs/soukromi.md, "Podepsaná recenze") — text je tu vždy vyplněný. */
export const productReviewFieldsFragment = graphql(`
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
`);

export const searchItemFieldsFragment = graphql(`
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
`);

/**
 * Upozornění ke zboží v moderátorském pohledu (docs/upozorneni.md, „Moderace") — i navržené
 * vazby s jistotou a zdůvodněním od agenta a neveřejná poznámka k ověření. Zboží ve vazbě nese
 * navíc EAN a jednotku gramáže, ať moderátor pozná správnou variantu bez otevírání detailu.
 */
export const moderationNoticeFieldsFragment = graphql(`
  fragment ModerationNoticeFields on ModerationNotice {
    id
    kind
    sentiment
    severity
    status
    origin
    # Jazyk titulku a textu níž; ostatní jazyky jsou v translations.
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
    # Úřední zdroj smí být zveřejněný i bez vazby; autoPublished = zveřejnil ho agent sám.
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
      # Jak vazba vznikla (přesný EAN, značka a model, podobný název, moderátor).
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
`);
