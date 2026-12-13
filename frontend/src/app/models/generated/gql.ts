/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    ": typeof types.CountriesDocument,
    "\n      mutation SubmitFeedback($input: FeedbackInput!) {\n        submitFeedback(input: $input) {\n          id\n        }\n      }\n    ": typeof types.SubmitFeedbackDocument,
    "\n      query FeedbackChallenge {\n        feedbackChallenge {\n          token\n          salt\n          difficulty\n        }\n      }\n    ": typeof types.FeedbackChallengeDocument,
    "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    ": typeof types.FxInfoDocument,
    "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n": typeof types.StoreFieldsFragmentDoc,
    "\n  fragment PhotoFields on Photo {\n    id\n    url\n    thumbnailUrl\n    width\n    height\n    caption\n    mine\n    hidden\n    attribution\n    kind\n    lang\n  }\n": typeof types.PhotoFieldsFragmentDoc,
    "\n  fragment ProfileFields on Profile {\n    firstName\n    lastName\n    phone\n    contactEmail\n    loginEmail\n    visibility\n    visibleFields {\n      field\n      audience\n    }\n    avatar {\n      ...PhotoFields\n    }\n  }\n": typeof types.ProfileFieldsFragmentDoc,
    "\n  fragment StoreDetailFields on Store {\n    ...StoreFields\n    photos {\n      ...PhotoFields\n    }\n  }\n": typeof types.StoreDetailFieldsFragmentDoc,
    "\n  fragment ConvertedPriceFields on ConvertedPrice {\n    amount\n    currency\n    rateDate\n  }\n": typeof types.ConvertedPriceFieldsFragmentDoc,
    "\n  fragment PriceCurrentFields on PriceCurrent {\n    store {\n      ...StoreFields\n    }\n    priceKind\n    unitPrice\n    priceAmount\n    currency\n    nObs\n    nEff\n    lastObservedAt\n    confidence\n    converted {\n      ...ConvertedPriceFields\n    }\n    promoValidTo\n  }\n": typeof types.PriceCurrentFieldsFragmentDoc,
    "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n": typeof types.ProductFieldsFragmentDoc,
    "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n  }\n": typeof types.ProductDetailFieldsFragmentDoc,
    "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n  }\n": typeof types.ProductSummaryFieldsFragmentDoc,
    "\n  fragment PublicationStatusFields on PublicationStatus {\n    state\n    confirmationsReceived\n    confirmationsRequired\n    verified\n  }\n": typeof types.PublicationStatusFieldsFragmentDoc,
    "\n  fragment ProductReviewFields on ProductReview {\n    id\n    stars\n    text\n    authorPublicUid\n    authorName\n    createdAt\n    updatedAt\n    mine\n  }\n": typeof types.ProductReviewFieldsFragmentDoc,
    "\n  fragment SearchItemFields on ProductSearchItem {\n    product {\n      ...ProductSummaryFields\n    }\n    observationCount\n    bestPrice\n    bestUnitPrice\n    currency\n    bestPriceObservations\n    lastObservedAt\n    qualityAverage\n    qualityCount\n    converted {\n      ...ConvertedPriceFields\n    }\n    convertedUnit {\n      ...ConvertedPriceFields\n    }\n    cheapestStore {\n      ...StoreFields\n    }\n  }\n": typeof types.SearchItemFieldsFragmentDoc,
    "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    title\n    body\n    sourceUrl\n    sourceName\n    sourcePublishedAt\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      lotText\n      chain {\n        id\n        name\n        chainType\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n": typeof types.ModerationNoticeFieldsFragmentDoc,
    "\n      mutation UpdatePhoto(\n        $id: ID!\n        $caption: String\n        $sortOrder: Int\n        $kind: PhotoKind\n        $lang: String\n      ) {\n        updatePhoto(id: $id, caption: $caption, sortOrder: $sortOrder, kind: $kind, lang: $lang) {\n          ...PhotoFields\n        }\n      }\n    ": typeof types.UpdatePhotoDocument,
    "\n      mutation DeletePhoto($id: ID!) {\n        deletePhoto(id: $id)\n      }\n    ": typeof types.DeletePhotoDocument,
    "\n      mutation FlagPhoto($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PHOTO, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": typeof types.FlagPhotoDocument,
    "\n      query FlaggedRecords($recordType: RecordType, $first: Int, $offset: Int) {\n        flaggedRecords(recordType: $recordType, first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            recordId\n            flagCount\n            firstFlaggedAt\n            lastFlaggedAt\n            reasons\n            hidden\n            authorPublicUid\n            authorHandle\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n            photo {\n              ...PhotoFields\n            }\n          }\n        }\n      }\n    ": typeof types.FlaggedRecordsDocument,
    "\n      mutation ResolveFlags(\n        $recordType: RecordType!\n        $recordId: ID!\n        $resolution: FlagResolution!\n      ) {\n        resolveFlags(recordType: $recordType, recordId: $recordId, resolution: $resolution)\n      }\n    ": typeof types.ResolveFlagsDocument,
    "\n      query DuplicateCandidates($first: Int, $offset: Int) {\n        duplicateCandidates(first: $first, offset: $offset) {\n          totalCount\n          items {\n            score\n            left {\n              ...ProductSummaryFields\n            }\n            right {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": typeof types.DuplicateCandidatesDocument,
    "\n      mutation RenameGenericProduct($productId: ID!, $name: String!) {\n        renameGenericProduct(productId: $productId, name: $name) {\n          ...ProductSummaryFields\n        }\n      }\n    ": typeof types.RenameGenericProductDocument,
    "\n      mutation MergeProducts($sourceId: ID!, $targetId: ID!) {\n        mergeProducts(sourceId: $sourceId, targetId: $targetId) {\n          ...ProductSummaryFields\n        }\n      }\n    ": typeof types.MergeProductsDocument,
    "\n      query ModerationObservations($productId: ID, $storeId: ID, $first: Int, $offset: Int) {\n        moderationObservations(\n          productId: $productId\n          storeId: $storeId\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            authorPublicUid\n            authorHandle\n            productPublication {\n              ...PublicationStatusFields\n            }\n            observation {\n              id\n              priceAmount\n              currency\n              priceKind\n              unitPrice\n              observedAt\n              status\n              product {\n                ...ProductSummaryFields\n              }\n              store {\n                ...StoreFields\n              }\n            }\n          }\n        }\n      }\n    ": typeof types.ModerationObservationsDocument,
    "\n      mutation SetObservationRejected($id: ID!, $rejected: Boolean!, $reason: String) {\n        setObservationRejected(id: $id, rejected: $rejected, reason: $reason) {\n          id\n          status\n        }\n      }\n    ": typeof types.SetObservationRejectedDocument,
    "\n      mutation SetUserSuspended($publicUid: ID!, $suspended: Boolean!, $reason: String) {\n        setUserSuspended(publicUid: $publicUid, suspended: $suspended, reason: $reason)\n      }\n    ": typeof types.SetUserSuspendedDocument,
    "\n      query FeedbackItems($handled: Boolean, $quarantined: Boolean, $first: Int, $offset: Int) {\n        feedbackItems(\n          handled: $handled\n          quarantined: $quarantined\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            id\n            category\n            message\n            contactEmail\n            clientKind\n            appVersion\n            platformInfo\n            locale\n            country\n            pageRef\n            diagnostics\n            createdAt\n            handled\n            handledNote\n            authorPublicUid\n            authorHandle\n            spamScore\n            spamReasons\n            quarantined\n          }\n        }\n      }\n    ": typeof types.FeedbackItemsDocument,
    "\n      mutation SetFeedbackHandled($id: ID!, $handled: Boolean!, $note: String) {\n        setFeedbackHandled(id: $id, handled: $handled, note: $note)\n      }\n    ": typeof types.SetFeedbackHandledDocument,
    "\n      mutation SetFeedbackQuarantined($id: ID!, $quarantined: Boolean!) {\n        setFeedbackQuarantined(id: $id, quarantined: $quarantined)\n      }\n    ": typeof types.SetFeedbackQuarantinedDocument,
    "\n      query ModerationNotices($status: NoticeStatus, $first: Int, $offset: Int) {\n        moderationNotices(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    ": typeof types.ModerationNoticesDocument,
    "\n      query NoticeDefaultValidUntil($kind: NoticeKind!, $validFrom: Date) {\n        noticeDefaultValidUntil(kind: $kind, validFrom: $validFrom)\n      }\n    ": typeof types.NoticeDefaultValidUntilDocument,
    "\n      mutation SaveNotice($input: NoticeInput!) {\n        saveNotice(input: $input) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": typeof types.SaveNoticeDocument,
    "\n      mutation PublishNotice($id: ID!) {\n        publishNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": typeof types.PublishNoticeDocument,
    "\n      mutation RejectNotice($id: ID!) {\n        rejectNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": typeof types.RejectNoticeDocument,
    "\n      mutation WithdrawNotice($id: ID!, $reason: String!) {\n        withdrawNotice(id: $id, reason: $reason) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": typeof types.WithdrawNoticeDocument,
    "\n      query MyProducts($first: Int, $offset: Int) {\n        myProducts(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": typeof types.MyProductsDocument,
    "\n      query MyStores($first: Int, $offset: Int) {\n        myStores(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": typeof types.MyStoresDocument,
    "\n      query MyObservations($first: Int, $offset: Int) {\n        myObservations(first: $first, offset: $offset) {\n          totalCount\n          items {\n            priceKind\n            priceAmount\n            unitPrice\n            currency\n            promoValidFrom\n            promoValidTo\n            observedAt\n            createdAt\n            converted {\n              ...ConvertedPriceFields\n            }\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": typeof types.MyObservationsDocument,
    "\n      query MyEdits($first: Int, $offset: Int) {\n        myEdits(first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            updatedAt\n            changedFields\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": typeof types.MyEditsDocument,
    "\n      query MyReviews($first: Int, $offset: Int) {\n        myReviews(first: $first, offset: $offset) {\n          totalCount\n          items {\n            stars\n            text\n            createdAt\n            updatedAt\n            hidden\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": typeof types.MyReviewsDocument,
    "\n      query SearchProducts(\n        $query: String!\n        $storeId: ID\n        $city: String\n        $categoryId: ID\n        $country: String\n        $sort: ProductSort\n        $first: Int\n        $offset: Int\n      ) {\n        searchProducts(\n          query: $query\n          storeId: $storeId\n          city: $city\n          categoryId: $categoryId\n          country: $country\n          sort: $sort\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...SearchItemFields\n          }\n        }\n      }\n    ": typeof types.SearchProductsDocument,
    "\n      query SearchFacets($country: String) {\n        searchFacets(country: $country) {\n          cities\n          stores {\n            ...StoreFields\n          }\n        }\n      }\n    ": typeof types.SearchFacetsDocument,
    "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n        }\n      }\n    ": typeof types.ProductDocument,
    "\n      query ProductLookupByCode($code: String!) {\n        productLookupByCode(code: $code) {\n          status\n          product {\n            ...ProductDetailFields\n          }\n          candidate {\n            code\n            name\n            # V jakém jazyce nabízený název doopravdy je — formulář podle toho upozorní,\n            # že zboží zatím český název nemá (docs/lokalizace.md).\n            nameLang\n            names {\n              lang\n              name\n              source\n              editedByMe\n            }\n            brandName\n            category {\n              id\n              name\n              slug\n              path\n            }\n            unitBase\n            netContentValue\n            netContentUom\n            image {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            images {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            sourceUrl\n            attribution\n          }\n        }\n      }\n    ": typeof types.ProductLookupByCodeDocument,
    "\n      query ProductSuggestions($name: String, $storeId: ID, $first: Int) {\n        productSuggestions(name: $name, storeId: $storeId, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    ": typeof types.ProductSuggestionsDocument,
    "\n      query Categories {\n        categories {\n          id\n          name\n          slug\n          path\n          sortOrder\n        }\n      }\n    ": typeof types.CategoriesDocument,
    "\n      mutation CreateProduct($input: CreateProductInput!) {\n        createProduct(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": typeof types.CreateProductDocument,
    "\n      mutation CreateProductFromOff($input: CreateProductFromOffInput!) {\n        createProductFromOff(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": typeof types.CreateProductFromOffDocument,
    "\n      mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {\n        updateProduct(id: $id, input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": typeof types.UpdateProductDocument,
    "\n      mutation RematchReceiptItem($productId: ID!, $targetId: ID!) {\n        rematchReceiptItem(productId: $productId, targetId: $targetId) {\n          product {\n            id\n            name\n          }\n          merged\n          votes\n          votesRequired\n        }\n      }\n    ": typeof types.RematchReceiptItemDocument,
    "\n      mutation FlagProduct($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PRODUCT, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": typeof types.FlagProductDocument,
    "\n      mutation FlagReview($recordId: ID!, $reason: String) {\n        flagRecord(recordType: REVIEW, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": typeof types.FlagReviewDocument,
    "\n      query PriceHistory($productId: ID!, $priceKind: PriceKind, $days: Int) {\n        priceHistory(productId: $productId, priceKind: $priceKind, days: $days) {\n          priceKind\n          days\n          currency\n          displayCurrency\n          rateAttribution\n          store {\n            ...StoreFields\n          }\n          points {\n            day\n            priceAmount\n            unitPrice\n            nObs\n            storeCount\n            convertedUnitPrice\n            convertedPriceAmount\n          }\n        }\n      }\n    ": typeof types.PriceHistoryDocument,
    "\n      mutation RateProduct($productId: ID!, $stars: Int!) {\n        rateProduct(productId: $productId, stars: $stars) {\n          average\n          count\n        }\n      }\n    ": typeof types.RateProductDocument,
    "\n      query ProductReviews($productId: ID!, $first: Int, $offset: Int) {\n        productReviews(productId: $productId, first: $first, offset: $offset) {\n          totalCount\n          hasMore\n          loginRequired\n          items {\n            ...ProductReviewFields\n          }\n        }\n      }\n    ": typeof types.ProductReviewsDocument,
    "\n      mutation SaveProductReviewText($productId: ID!, $text: String!) {\n        saveProductReviewText(productId: $productId, text: $text) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    ": typeof types.SaveProductReviewTextDocument,
    "\n      mutation DeleteProductReviewText($productId: ID!) {\n        deleteProductReviewText(productId: $productId) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    ": typeof types.DeleteProductReviewTextDocument,
    "\n      mutation SubmitObservations($input: SubmitObservationsInput!) {\n        submitObservations(input: $input) {\n          id\n          priceAmount\n          currency\n          unitPrice\n          priceKind\n          quantityBasis\n          promoValidFrom\n          promoValidTo\n          observedAt\n          status\n        }\n      }\n    ": typeof types.SubmitObservationsDocument,
    "\n  fragment ReceiptListFields on Receipt {\n    id\n    processingStatus\n    reviewStatus\n    createdAt\n    processedAt\n    purchasedAt\n    storeNameRaw\n    totalAmount\n    currency\n    store {\n      ...StoreFields\n    }\n    unseen\n    imagesDeletedAt\n    lineCounts {\n      total\n      unmatched\n      suggested\n      matched\n      ignored\n    }\n  }\n": typeof types.ReceiptListFieldsFragmentDoc,
    "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n  }\n": typeof types.ReceiptLineFieldsFragmentDoc,
    "\n  fragment ReceiptDetailFields on Receipt {\n    ...ReceiptListFields\n    storeAddressRaw\n    storeIcoRaw\n    # Kontrolní součet workeru — řídí jen upozornění nad seznamem řádků (receipt-status.ts, sumCheck).\n    sumStatus\n    computedTotal\n    loyaltyCardUsed\n    suggestedStore {\n      ...StoreFields\n    }\n    imagePaths\n    lines {\n      ...ReceiptLineFields\n    }\n  }\n": typeof types.ReceiptDetailFieldsFragmentDoc,
    "\n      query ReceiptSummary {\n        receiptSummary {\n          unseenCount\n          consentVersion\n        }\n      }\n    ": typeof types.ReceiptSummaryDocument,
    "\n      query MyReceipts($first: Int, $offset: Int, $filter: ReceiptListFilter) {\n        myReceipts(first: $first, offset: $offset, filter: $filter) {\n          items {\n            ...ReceiptListFields\n          }\n          totalCount\n          hasMore\n          filterCounts {\n            all\n            toReview\n            processing\n            done\n            failed\n          }\n        }\n      }\n    ": typeof types.MyReceiptsDocument,
    "\n      query Receipt($id: ID!) {\n        receipt(id: $id) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": typeof types.ReceiptDocument,
    "\n      query ReceiptLineSuggestions($lineId: ID!, $query: String, $first: Int) {\n        receiptLineSuggestions(lineId: $lineId, query: $query, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    ": typeof types.ReceiptLineSuggestionsDocument,
    "\n      query ReceiptLineProductDefaults($lineId: ID!) {\n        receiptLineProductDefaults(lineId: $lineId) {\n          name\n          code\n          category {\n            id\n          }\n          categorySource\n          netContentValue\n          netContentUom\n          isVariableWeight\n          netContentSource\n        }\n      }\n    ": typeof types.ReceiptLineProductDefaultsDocument,
    "\n      mutation UpdateReceiptHeader($id: ID!, $storeId: ID, $purchasedAt: DateTime) {\n        updateReceiptHeader(id: $id, storeId: $storeId, purchasedAt: $purchasedAt) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": typeof types.UpdateReceiptHeaderDocument,
    "\n      mutation SetReceiptLoyaltyCard($id: ID!, $used: Boolean) {\n        setReceiptLoyaltyCard(id: $id, used: $used) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": typeof types.SetReceiptLoyaltyCardDocument,
    "\n      mutation MatchReceiptLine($lineId: ID!, $productId: ID!, $newProduct: Boolean) {\n        matchReceiptLine(lineId: $lineId, productId: $productId, newProduct: $newProduct) {\n          ...ReceiptLineFields\n        }\n      }\n    ": typeof types.MatchReceiptLineDocument,
    "\n      mutation IgnoreReceiptLine($lineId: ID!) {\n        ignoreReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    ": typeof types.IgnoreReceiptLineDocument,
    "\n      mutation UnmatchReceiptLine($lineId: ID!) {\n        unmatchReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    ": typeof types.UnmatchReceiptLineDocument,
    "\n      mutation ConfirmReceiptLines($receiptId: ID!, $lineIds: [ID!]!, $publishUnmatched: Boolean) {\n        confirmReceiptLines(\n          receiptId: $receiptId\n          lineIds: $lineIds\n          publishUnmatched: $publishUnmatched\n        ) {\n          receipt {\n            ...ReceiptDetailFields\n          }\n          confirmed\n          skipped {\n            ...ReceiptLineFields\n          }\n        }\n      }\n    ": typeof types.ConfirmReceiptLinesDocument,
    "\n      mutation MarkReceiptSeen($id: ID!) {\n        markReceiptSeen(id: $id) {\n          id\n          unseen\n        }\n      }\n    ": typeof types.MarkReceiptSeenDocument,
    "\n      mutation DeleteReceipt($id: ID!) {\n        deleteReceipt(id: $id)\n      }\n    ": typeof types.DeleteReceiptDocument,
    "\n      query NearbyStores($lat: Float!, $lon: Float!, $radiusKm: Float) {\n        nearbyStores(lat: $lat, lon: $lon, radiusKm: $radiusKm) {\n          ...StoreFields\n        }\n      }\n    ": typeof types.NearbyStoresDocument,
    "\n      query SearchStores($query: String, $city: String, $first: Int) {\n        searchStores(query: $query, city: $city, first: $first) {\n          totalCount\n          hasMore\n          items {\n            ...StoreFields\n          }\n        }\n      }\n    ": typeof types.SearchStoresDocument,
    "\n      query Store($id: ID!) {\n        store(id: $id) {\n          ...StoreDetailFields\n        }\n      }\n    ": typeof types.StoreDocument,
    "\n      mutation CreateStore($input: CreateStoreInput!) {\n        createStore(input: $input) {\n          ...StoreFields\n        }\n      }\n    ": typeof types.CreateStoreDocument,
    "\n      mutation UpdateStore($id: ID!, $input: UpdateStoreInput!) {\n        updateStore(id: $id, input: $input) {\n          ...StoreFields\n        }\n      }\n    ": typeof types.UpdateStoreDocument,
    "\n      mutation FlagStore($recordId: ID!, $reason: String) {\n        flagRecord(recordType: STORE, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": typeof types.FlagStoreDocument,
    "\n      query OsmStoresAtAddress(\n        $name: String\n        $street: String\n        $city: String!\n        $postalCode: String\n        $country: String\n      ) {\n        osmStoresAtAddress(\n          name: $name\n          street: $street\n          city: $city\n          postalCode: $postalCode\n          country: $country\n        ) {\n          status\n          attribution\n          candidates {\n            name\n            street\n            city\n            postalCode\n            country\n            lat\n            lon\n            osmRef\n            brand\n          }\n        }\n      }\n    ": typeof types.OsmStoresAtAddressDocument,
    "\n      query GeocodeAddress($street: String, $city: String!, $postalCode: String, $country: String) {\n        geocodeAddress(street: $street, city: $city, postalCode: $postalCode, country: $country) {\n          attribution\n          candidates {\n            lat\n            lon\n            displayName\n            osmRef\n          }\n        }\n      }\n    ": typeof types.GeocodeAddressDocument,
    "\n      query ReverseGeocode($lat: Float!, $lon: Float!) {\n        reverseGeocode(lat: $lat, lon: $lon) {\n          status\n          street\n          city\n          postalCode\n          country\n          osmRef\n          attribution\n        }\n      }\n    ": typeof types.ReverseGeocodeDocument,
    "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n        }\n      }\n    ": typeof types.ChainsDocument,
    "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    ": typeof types.CompanyByIcoDocument,
    "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.MeDocument,
    "\n      mutation SetLocale($locale: String!, $country: String) {\n        setLocale(locale: $locale, country: $country) {\n          locale\n          country\n        }\n      }\n    ": typeof types.SetLocaleDocument,
    "\n      mutation UpdateProfile($input: UpdateProfileInput!) {\n        updateProfile(input: $input) {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.UpdateProfileDocument,
    "\n      mutation DeleteAvatar {\n        deleteAvatar {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.DeleteAvatarDocument,
};
const documents: Documents = {
    "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    ": types.CountriesDocument,
    "\n      mutation SubmitFeedback($input: FeedbackInput!) {\n        submitFeedback(input: $input) {\n          id\n        }\n      }\n    ": types.SubmitFeedbackDocument,
    "\n      query FeedbackChallenge {\n        feedbackChallenge {\n          token\n          salt\n          difficulty\n        }\n      }\n    ": types.FeedbackChallengeDocument,
    "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    ": types.FxInfoDocument,
    "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n": types.StoreFieldsFragmentDoc,
    "\n  fragment PhotoFields on Photo {\n    id\n    url\n    thumbnailUrl\n    width\n    height\n    caption\n    mine\n    hidden\n    attribution\n    kind\n    lang\n  }\n": types.PhotoFieldsFragmentDoc,
    "\n  fragment ProfileFields on Profile {\n    firstName\n    lastName\n    phone\n    contactEmail\n    loginEmail\n    visibility\n    visibleFields {\n      field\n      audience\n    }\n    avatar {\n      ...PhotoFields\n    }\n  }\n": types.ProfileFieldsFragmentDoc,
    "\n  fragment StoreDetailFields on Store {\n    ...StoreFields\n    photos {\n      ...PhotoFields\n    }\n  }\n": types.StoreDetailFieldsFragmentDoc,
    "\n  fragment ConvertedPriceFields on ConvertedPrice {\n    amount\n    currency\n    rateDate\n  }\n": types.ConvertedPriceFieldsFragmentDoc,
    "\n  fragment PriceCurrentFields on PriceCurrent {\n    store {\n      ...StoreFields\n    }\n    priceKind\n    unitPrice\n    priceAmount\n    currency\n    nObs\n    nEff\n    lastObservedAt\n    confidence\n    converted {\n      ...ConvertedPriceFields\n    }\n    promoValidTo\n  }\n": types.PriceCurrentFieldsFragmentDoc,
    "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n": types.ProductFieldsFragmentDoc,
    "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n  }\n": types.ProductDetailFieldsFragmentDoc,
    "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n  }\n": types.ProductSummaryFieldsFragmentDoc,
    "\n  fragment PublicationStatusFields on PublicationStatus {\n    state\n    confirmationsReceived\n    confirmationsRequired\n    verified\n  }\n": types.PublicationStatusFieldsFragmentDoc,
    "\n  fragment ProductReviewFields on ProductReview {\n    id\n    stars\n    text\n    authorPublicUid\n    authorName\n    createdAt\n    updatedAt\n    mine\n  }\n": types.ProductReviewFieldsFragmentDoc,
    "\n  fragment SearchItemFields on ProductSearchItem {\n    product {\n      ...ProductSummaryFields\n    }\n    observationCount\n    bestPrice\n    bestUnitPrice\n    currency\n    bestPriceObservations\n    lastObservedAt\n    qualityAverage\n    qualityCount\n    converted {\n      ...ConvertedPriceFields\n    }\n    convertedUnit {\n      ...ConvertedPriceFields\n    }\n    cheapestStore {\n      ...StoreFields\n    }\n  }\n": types.SearchItemFieldsFragmentDoc,
    "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    title\n    body\n    sourceUrl\n    sourceName\n    sourcePublishedAt\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      lotText\n      chain {\n        id\n        name\n        chainType\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n": types.ModerationNoticeFieldsFragmentDoc,
    "\n      mutation UpdatePhoto(\n        $id: ID!\n        $caption: String\n        $sortOrder: Int\n        $kind: PhotoKind\n        $lang: String\n      ) {\n        updatePhoto(id: $id, caption: $caption, sortOrder: $sortOrder, kind: $kind, lang: $lang) {\n          ...PhotoFields\n        }\n      }\n    ": types.UpdatePhotoDocument,
    "\n      mutation DeletePhoto($id: ID!) {\n        deletePhoto(id: $id)\n      }\n    ": types.DeletePhotoDocument,
    "\n      mutation FlagPhoto($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PHOTO, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": types.FlagPhotoDocument,
    "\n      query FlaggedRecords($recordType: RecordType, $first: Int, $offset: Int) {\n        flaggedRecords(recordType: $recordType, first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            recordId\n            flagCount\n            firstFlaggedAt\n            lastFlaggedAt\n            reasons\n            hidden\n            authorPublicUid\n            authorHandle\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n            photo {\n              ...PhotoFields\n            }\n          }\n        }\n      }\n    ": types.FlaggedRecordsDocument,
    "\n      mutation ResolveFlags(\n        $recordType: RecordType!\n        $recordId: ID!\n        $resolution: FlagResolution!\n      ) {\n        resolveFlags(recordType: $recordType, recordId: $recordId, resolution: $resolution)\n      }\n    ": types.ResolveFlagsDocument,
    "\n      query DuplicateCandidates($first: Int, $offset: Int) {\n        duplicateCandidates(first: $first, offset: $offset) {\n          totalCount\n          items {\n            score\n            left {\n              ...ProductSummaryFields\n            }\n            right {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": types.DuplicateCandidatesDocument,
    "\n      mutation RenameGenericProduct($productId: ID!, $name: String!) {\n        renameGenericProduct(productId: $productId, name: $name) {\n          ...ProductSummaryFields\n        }\n      }\n    ": types.RenameGenericProductDocument,
    "\n      mutation MergeProducts($sourceId: ID!, $targetId: ID!) {\n        mergeProducts(sourceId: $sourceId, targetId: $targetId) {\n          ...ProductSummaryFields\n        }\n      }\n    ": types.MergeProductsDocument,
    "\n      query ModerationObservations($productId: ID, $storeId: ID, $first: Int, $offset: Int) {\n        moderationObservations(\n          productId: $productId\n          storeId: $storeId\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            authorPublicUid\n            authorHandle\n            productPublication {\n              ...PublicationStatusFields\n            }\n            observation {\n              id\n              priceAmount\n              currency\n              priceKind\n              unitPrice\n              observedAt\n              status\n              product {\n                ...ProductSummaryFields\n              }\n              store {\n                ...StoreFields\n              }\n            }\n          }\n        }\n      }\n    ": types.ModerationObservationsDocument,
    "\n      mutation SetObservationRejected($id: ID!, $rejected: Boolean!, $reason: String) {\n        setObservationRejected(id: $id, rejected: $rejected, reason: $reason) {\n          id\n          status\n        }\n      }\n    ": types.SetObservationRejectedDocument,
    "\n      mutation SetUserSuspended($publicUid: ID!, $suspended: Boolean!, $reason: String) {\n        setUserSuspended(publicUid: $publicUid, suspended: $suspended, reason: $reason)\n      }\n    ": types.SetUserSuspendedDocument,
    "\n      query FeedbackItems($handled: Boolean, $quarantined: Boolean, $first: Int, $offset: Int) {\n        feedbackItems(\n          handled: $handled\n          quarantined: $quarantined\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            id\n            category\n            message\n            contactEmail\n            clientKind\n            appVersion\n            platformInfo\n            locale\n            country\n            pageRef\n            diagnostics\n            createdAt\n            handled\n            handledNote\n            authorPublicUid\n            authorHandle\n            spamScore\n            spamReasons\n            quarantined\n          }\n        }\n      }\n    ": types.FeedbackItemsDocument,
    "\n      mutation SetFeedbackHandled($id: ID!, $handled: Boolean!, $note: String) {\n        setFeedbackHandled(id: $id, handled: $handled, note: $note)\n      }\n    ": types.SetFeedbackHandledDocument,
    "\n      mutation SetFeedbackQuarantined($id: ID!, $quarantined: Boolean!) {\n        setFeedbackQuarantined(id: $id, quarantined: $quarantined)\n      }\n    ": types.SetFeedbackQuarantinedDocument,
    "\n      query ModerationNotices($status: NoticeStatus, $first: Int, $offset: Int) {\n        moderationNotices(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    ": types.ModerationNoticesDocument,
    "\n      query NoticeDefaultValidUntil($kind: NoticeKind!, $validFrom: Date) {\n        noticeDefaultValidUntil(kind: $kind, validFrom: $validFrom)\n      }\n    ": types.NoticeDefaultValidUntilDocument,
    "\n      mutation SaveNotice($input: NoticeInput!) {\n        saveNotice(input: $input) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": types.SaveNoticeDocument,
    "\n      mutation PublishNotice($id: ID!) {\n        publishNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": types.PublishNoticeDocument,
    "\n      mutation RejectNotice($id: ID!) {\n        rejectNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": types.RejectNoticeDocument,
    "\n      mutation WithdrawNotice($id: ID!, $reason: String!) {\n        withdrawNotice(id: $id, reason: $reason) {\n          ...ModerationNoticeFields\n        }\n      }\n    ": types.WithdrawNoticeDocument,
    "\n      query MyProducts($first: Int, $offset: Int) {\n        myProducts(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": types.MyProductsDocument,
    "\n      query MyStores($first: Int, $offset: Int) {\n        myStores(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": types.MyStoresDocument,
    "\n      query MyObservations($first: Int, $offset: Int) {\n        myObservations(first: $first, offset: $offset) {\n          totalCount\n          items {\n            priceKind\n            priceAmount\n            unitPrice\n            currency\n            promoValidFrom\n            promoValidTo\n            observedAt\n            createdAt\n            converted {\n              ...ConvertedPriceFields\n            }\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": types.MyObservationsDocument,
    "\n      query MyEdits($first: Int, $offset: Int) {\n        myEdits(first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            updatedAt\n            changedFields\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    ": types.MyEditsDocument,
    "\n      query MyReviews($first: Int, $offset: Int) {\n        myReviews(first: $first, offset: $offset) {\n          totalCount\n          items {\n            stars\n            text\n            createdAt\n            updatedAt\n            hidden\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    ": types.MyReviewsDocument,
    "\n      query SearchProducts(\n        $query: String!\n        $storeId: ID\n        $city: String\n        $categoryId: ID\n        $country: String\n        $sort: ProductSort\n        $first: Int\n        $offset: Int\n      ) {\n        searchProducts(\n          query: $query\n          storeId: $storeId\n          city: $city\n          categoryId: $categoryId\n          country: $country\n          sort: $sort\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...SearchItemFields\n          }\n        }\n      }\n    ": types.SearchProductsDocument,
    "\n      query SearchFacets($country: String) {\n        searchFacets(country: $country) {\n          cities\n          stores {\n            ...StoreFields\n          }\n        }\n      }\n    ": types.SearchFacetsDocument,
    "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n        }\n      }\n    ": types.ProductDocument,
    "\n      query ProductLookupByCode($code: String!) {\n        productLookupByCode(code: $code) {\n          status\n          product {\n            ...ProductDetailFields\n          }\n          candidate {\n            code\n            name\n            # V jakém jazyce nabízený název doopravdy je — formulář podle toho upozorní,\n            # že zboží zatím český název nemá (docs/lokalizace.md).\n            nameLang\n            names {\n              lang\n              name\n              source\n              editedByMe\n            }\n            brandName\n            category {\n              id\n              name\n              slug\n              path\n            }\n            unitBase\n            netContentValue\n            netContentUom\n            image {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            images {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            sourceUrl\n            attribution\n          }\n        }\n      }\n    ": types.ProductLookupByCodeDocument,
    "\n      query ProductSuggestions($name: String, $storeId: ID, $first: Int) {\n        productSuggestions(name: $name, storeId: $storeId, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    ": types.ProductSuggestionsDocument,
    "\n      query Categories {\n        categories {\n          id\n          name\n          slug\n          path\n          sortOrder\n        }\n      }\n    ": types.CategoriesDocument,
    "\n      mutation CreateProduct($input: CreateProductInput!) {\n        createProduct(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": types.CreateProductDocument,
    "\n      mutation CreateProductFromOff($input: CreateProductFromOffInput!) {\n        createProductFromOff(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": types.CreateProductFromOffDocument,
    "\n      mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {\n        updateProduct(id: $id, input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    ": types.UpdateProductDocument,
    "\n      mutation RematchReceiptItem($productId: ID!, $targetId: ID!) {\n        rematchReceiptItem(productId: $productId, targetId: $targetId) {\n          product {\n            id\n            name\n          }\n          merged\n          votes\n          votesRequired\n        }\n      }\n    ": types.RematchReceiptItemDocument,
    "\n      mutation FlagProduct($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PRODUCT, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": types.FlagProductDocument,
    "\n      mutation FlagReview($recordId: ID!, $reason: String) {\n        flagRecord(recordType: REVIEW, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": types.FlagReviewDocument,
    "\n      query PriceHistory($productId: ID!, $priceKind: PriceKind, $days: Int) {\n        priceHistory(productId: $productId, priceKind: $priceKind, days: $days) {\n          priceKind\n          days\n          currency\n          displayCurrency\n          rateAttribution\n          store {\n            ...StoreFields\n          }\n          points {\n            day\n            priceAmount\n            unitPrice\n            nObs\n            storeCount\n            convertedUnitPrice\n            convertedPriceAmount\n          }\n        }\n      }\n    ": types.PriceHistoryDocument,
    "\n      mutation RateProduct($productId: ID!, $stars: Int!) {\n        rateProduct(productId: $productId, stars: $stars) {\n          average\n          count\n        }\n      }\n    ": types.RateProductDocument,
    "\n      query ProductReviews($productId: ID!, $first: Int, $offset: Int) {\n        productReviews(productId: $productId, first: $first, offset: $offset) {\n          totalCount\n          hasMore\n          loginRequired\n          items {\n            ...ProductReviewFields\n          }\n        }\n      }\n    ": types.ProductReviewsDocument,
    "\n      mutation SaveProductReviewText($productId: ID!, $text: String!) {\n        saveProductReviewText(productId: $productId, text: $text) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    ": types.SaveProductReviewTextDocument,
    "\n      mutation DeleteProductReviewText($productId: ID!) {\n        deleteProductReviewText(productId: $productId) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    ": types.DeleteProductReviewTextDocument,
    "\n      mutation SubmitObservations($input: SubmitObservationsInput!) {\n        submitObservations(input: $input) {\n          id\n          priceAmount\n          currency\n          unitPrice\n          priceKind\n          quantityBasis\n          promoValidFrom\n          promoValidTo\n          observedAt\n          status\n        }\n      }\n    ": types.SubmitObservationsDocument,
    "\n  fragment ReceiptListFields on Receipt {\n    id\n    processingStatus\n    reviewStatus\n    createdAt\n    processedAt\n    purchasedAt\n    storeNameRaw\n    totalAmount\n    currency\n    store {\n      ...StoreFields\n    }\n    unseen\n    imagesDeletedAt\n    lineCounts {\n      total\n      unmatched\n      suggested\n      matched\n      ignored\n    }\n  }\n": types.ReceiptListFieldsFragmentDoc,
    "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n  }\n": types.ReceiptLineFieldsFragmentDoc,
    "\n  fragment ReceiptDetailFields on Receipt {\n    ...ReceiptListFields\n    storeAddressRaw\n    storeIcoRaw\n    # Kontrolní součet workeru — řídí jen upozornění nad seznamem řádků (receipt-status.ts, sumCheck).\n    sumStatus\n    computedTotal\n    loyaltyCardUsed\n    suggestedStore {\n      ...StoreFields\n    }\n    imagePaths\n    lines {\n      ...ReceiptLineFields\n    }\n  }\n": types.ReceiptDetailFieldsFragmentDoc,
    "\n      query ReceiptSummary {\n        receiptSummary {\n          unseenCount\n          consentVersion\n        }\n      }\n    ": types.ReceiptSummaryDocument,
    "\n      query MyReceipts($first: Int, $offset: Int, $filter: ReceiptListFilter) {\n        myReceipts(first: $first, offset: $offset, filter: $filter) {\n          items {\n            ...ReceiptListFields\n          }\n          totalCount\n          hasMore\n          filterCounts {\n            all\n            toReview\n            processing\n            done\n            failed\n          }\n        }\n      }\n    ": types.MyReceiptsDocument,
    "\n      query Receipt($id: ID!) {\n        receipt(id: $id) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": types.ReceiptDocument,
    "\n      query ReceiptLineSuggestions($lineId: ID!, $query: String, $first: Int) {\n        receiptLineSuggestions(lineId: $lineId, query: $query, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    ": types.ReceiptLineSuggestionsDocument,
    "\n      query ReceiptLineProductDefaults($lineId: ID!) {\n        receiptLineProductDefaults(lineId: $lineId) {\n          name\n          code\n          category {\n            id\n          }\n          categorySource\n          netContentValue\n          netContentUom\n          isVariableWeight\n          netContentSource\n        }\n      }\n    ": types.ReceiptLineProductDefaultsDocument,
    "\n      mutation UpdateReceiptHeader($id: ID!, $storeId: ID, $purchasedAt: DateTime) {\n        updateReceiptHeader(id: $id, storeId: $storeId, purchasedAt: $purchasedAt) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": types.UpdateReceiptHeaderDocument,
    "\n      mutation SetReceiptLoyaltyCard($id: ID!, $used: Boolean) {\n        setReceiptLoyaltyCard(id: $id, used: $used) {\n          ...ReceiptDetailFields\n        }\n      }\n    ": types.SetReceiptLoyaltyCardDocument,
    "\n      mutation MatchReceiptLine($lineId: ID!, $productId: ID!, $newProduct: Boolean) {\n        matchReceiptLine(lineId: $lineId, productId: $productId, newProduct: $newProduct) {\n          ...ReceiptLineFields\n        }\n      }\n    ": types.MatchReceiptLineDocument,
    "\n      mutation IgnoreReceiptLine($lineId: ID!) {\n        ignoreReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    ": types.IgnoreReceiptLineDocument,
    "\n      mutation UnmatchReceiptLine($lineId: ID!) {\n        unmatchReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    ": types.UnmatchReceiptLineDocument,
    "\n      mutation ConfirmReceiptLines($receiptId: ID!, $lineIds: [ID!]!, $publishUnmatched: Boolean) {\n        confirmReceiptLines(\n          receiptId: $receiptId\n          lineIds: $lineIds\n          publishUnmatched: $publishUnmatched\n        ) {\n          receipt {\n            ...ReceiptDetailFields\n          }\n          confirmed\n          skipped {\n            ...ReceiptLineFields\n          }\n        }\n      }\n    ": types.ConfirmReceiptLinesDocument,
    "\n      mutation MarkReceiptSeen($id: ID!) {\n        markReceiptSeen(id: $id) {\n          id\n          unseen\n        }\n      }\n    ": types.MarkReceiptSeenDocument,
    "\n      mutation DeleteReceipt($id: ID!) {\n        deleteReceipt(id: $id)\n      }\n    ": types.DeleteReceiptDocument,
    "\n      query NearbyStores($lat: Float!, $lon: Float!, $radiusKm: Float) {\n        nearbyStores(lat: $lat, lon: $lon, radiusKm: $radiusKm) {\n          ...StoreFields\n        }\n      }\n    ": types.NearbyStoresDocument,
    "\n      query SearchStores($query: String, $city: String, $first: Int) {\n        searchStores(query: $query, city: $city, first: $first) {\n          totalCount\n          hasMore\n          items {\n            ...StoreFields\n          }\n        }\n      }\n    ": types.SearchStoresDocument,
    "\n      query Store($id: ID!) {\n        store(id: $id) {\n          ...StoreDetailFields\n        }\n      }\n    ": types.StoreDocument,
    "\n      mutation CreateStore($input: CreateStoreInput!) {\n        createStore(input: $input) {\n          ...StoreFields\n        }\n      }\n    ": types.CreateStoreDocument,
    "\n      mutation UpdateStore($id: ID!, $input: UpdateStoreInput!) {\n        updateStore(id: $id, input: $input) {\n          ...StoreFields\n        }\n      }\n    ": types.UpdateStoreDocument,
    "\n      mutation FlagStore($recordId: ID!, $reason: String) {\n        flagRecord(recordType: STORE, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    ": types.FlagStoreDocument,
    "\n      query OsmStoresAtAddress(\n        $name: String\n        $street: String\n        $city: String!\n        $postalCode: String\n        $country: String\n      ) {\n        osmStoresAtAddress(\n          name: $name\n          street: $street\n          city: $city\n          postalCode: $postalCode\n          country: $country\n        ) {\n          status\n          attribution\n          candidates {\n            name\n            street\n            city\n            postalCode\n            country\n            lat\n            lon\n            osmRef\n            brand\n          }\n        }\n      }\n    ": types.OsmStoresAtAddressDocument,
    "\n      query GeocodeAddress($street: String, $city: String!, $postalCode: String, $country: String) {\n        geocodeAddress(street: $street, city: $city, postalCode: $postalCode, country: $country) {\n          attribution\n          candidates {\n            lat\n            lon\n            displayName\n            osmRef\n          }\n        }\n      }\n    ": types.GeocodeAddressDocument,
    "\n      query ReverseGeocode($lat: Float!, $lon: Float!) {\n        reverseGeocode(lat: $lat, lon: $lon) {\n          status\n          street\n          city\n          postalCode\n          country\n          osmRef\n          attribution\n        }\n      }\n    ": types.ReverseGeocodeDocument,
    "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n        }\n      }\n    ": types.ChainsDocument,
    "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    ": types.CompanyByIcoDocument,
    "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.MeDocument,
    "\n      mutation SetLocale($locale: String!, $country: String) {\n        setLocale(locale: $locale, country: $country) {\n          locale\n          country\n        }\n      }\n    ": types.SetLocaleDocument,
    "\n      mutation UpdateProfile($input: UpdateProfileInput!) {\n        updateProfile(input: $input) {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.UpdateProfileDocument,
    "\n      mutation DeleteAvatar {\n        deleteAvatar {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.DeleteAvatarDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    "): typeof import('./graphql').CountriesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SubmitFeedback($input: FeedbackInput!) {\n        submitFeedback(input: $input) {\n          id\n        }\n      }\n    "): typeof import('./graphql').SubmitFeedbackDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FeedbackChallenge {\n        feedbackChallenge {\n          token\n          salt\n          difficulty\n        }\n      }\n    "): typeof import('./graphql').FeedbackChallengeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    "): typeof import('./graphql').FxInfoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n"): typeof import('./graphql').StoreFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PhotoFields on Photo {\n    id\n    url\n    thumbnailUrl\n    width\n    height\n    caption\n    mine\n    hidden\n    attribution\n    kind\n    lang\n  }\n"): typeof import('./graphql').PhotoFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProfileFields on Profile {\n    firstName\n    lastName\n    phone\n    contactEmail\n    loginEmail\n    visibility\n    visibleFields {\n      field\n      audience\n    }\n    avatar {\n      ...PhotoFields\n    }\n  }\n"): typeof import('./graphql').ProfileFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment StoreDetailFields on Store {\n    ...StoreFields\n    photos {\n      ...PhotoFields\n    }\n  }\n"): typeof import('./graphql').StoreDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ConvertedPriceFields on ConvertedPrice {\n    amount\n    currency\n    rateDate\n  }\n"): typeof import('./graphql').ConvertedPriceFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PriceCurrentFields on PriceCurrent {\n    store {\n      ...StoreFields\n    }\n    priceKind\n    unitPrice\n    priceAmount\n    currency\n    nObs\n    nEff\n    lastObservedAt\n    confidence\n    converted {\n      ...ConvertedPriceFields\n    }\n    promoValidTo\n  }\n"): typeof import('./graphql').PriceCurrentFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n"): typeof import('./graphql').ProductFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n  }\n"): typeof import('./graphql').ProductDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n  }\n"): typeof import('./graphql').ProductSummaryFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PublicationStatusFields on PublicationStatus {\n    state\n    confirmationsReceived\n    confirmationsRequired\n    verified\n  }\n"): typeof import('./graphql').PublicationStatusFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductReviewFields on ProductReview {\n    id\n    stars\n    text\n    authorPublicUid\n    authorName\n    createdAt\n    updatedAt\n    mine\n  }\n"): typeof import('./graphql').ProductReviewFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment SearchItemFields on ProductSearchItem {\n    product {\n      ...ProductSummaryFields\n    }\n    observationCount\n    bestPrice\n    bestUnitPrice\n    currency\n    bestPriceObservations\n    lastObservedAt\n    qualityAverage\n    qualityCount\n    converted {\n      ...ConvertedPriceFields\n    }\n    convertedUnit {\n      ...ConvertedPriceFields\n    }\n    cheapestStore {\n      ...StoreFields\n    }\n  }\n"): typeof import('./graphql').SearchItemFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    title\n    body\n    sourceUrl\n    sourceName\n    sourcePublishedAt\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      lotText\n      chain {\n        id\n        name\n        chainType\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n"): typeof import('./graphql').ModerationNoticeFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdatePhoto(\n        $id: ID!\n        $caption: String\n        $sortOrder: Int\n        $kind: PhotoKind\n        $lang: String\n      ) {\n        updatePhoto(id: $id, caption: $caption, sortOrder: $sortOrder, kind: $kind, lang: $lang) {\n          ...PhotoFields\n        }\n      }\n    "): typeof import('./graphql').UpdatePhotoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeletePhoto($id: ID!) {\n        deletePhoto(id: $id)\n      }\n    "): typeof import('./graphql').DeletePhotoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation FlagPhoto($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PHOTO, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    "): typeof import('./graphql').FlagPhotoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FlaggedRecords($recordType: RecordType, $first: Int, $offset: Int) {\n        flaggedRecords(recordType: $recordType, first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            recordId\n            flagCount\n            firstFlaggedAt\n            lastFlaggedAt\n            reasons\n            hidden\n            authorPublicUid\n            authorHandle\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n            photo {\n              ...PhotoFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').FlaggedRecordsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation ResolveFlags(\n        $recordType: RecordType!\n        $recordId: ID!\n        $resolution: FlagResolution!\n      ) {\n        resolveFlags(recordType: $recordType, recordId: $recordId, resolution: $resolution)\n      }\n    "): typeof import('./graphql').ResolveFlagsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query DuplicateCandidates($first: Int, $offset: Int) {\n        duplicateCandidates(first: $first, offset: $offset) {\n          totalCount\n          items {\n            score\n            left {\n              ...ProductSummaryFields\n            }\n            right {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').DuplicateCandidatesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RenameGenericProduct($productId: ID!, $name: String!) {\n        renameGenericProduct(productId: $productId, name: $name) {\n          ...ProductSummaryFields\n        }\n      }\n    "): typeof import('./graphql').RenameGenericProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation MergeProducts($sourceId: ID!, $targetId: ID!) {\n        mergeProducts(sourceId: $sourceId, targetId: $targetId) {\n          ...ProductSummaryFields\n        }\n      }\n    "): typeof import('./graphql').MergeProductsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ModerationObservations($productId: ID, $storeId: ID, $first: Int, $offset: Int) {\n        moderationObservations(\n          productId: $productId\n          storeId: $storeId\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            authorPublicUid\n            authorHandle\n            productPublication {\n              ...PublicationStatusFields\n            }\n            observation {\n              id\n              priceAmount\n              currency\n              priceKind\n              unitPrice\n              observedAt\n              status\n              product {\n                ...ProductSummaryFields\n              }\n              store {\n                ...StoreFields\n              }\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').ModerationObservationsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetObservationRejected($id: ID!, $rejected: Boolean!, $reason: String) {\n        setObservationRejected(id: $id, rejected: $rejected, reason: $reason) {\n          id\n          status\n        }\n      }\n    "): typeof import('./graphql').SetObservationRejectedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetUserSuspended($publicUid: ID!, $suspended: Boolean!, $reason: String) {\n        setUserSuspended(publicUid: $publicUid, suspended: $suspended, reason: $reason)\n      }\n    "): typeof import('./graphql').SetUserSuspendedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FeedbackItems($handled: Boolean, $quarantined: Boolean, $first: Int, $offset: Int) {\n        feedbackItems(\n          handled: $handled\n          quarantined: $quarantined\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          items {\n            id\n            category\n            message\n            contactEmail\n            clientKind\n            appVersion\n            platformInfo\n            locale\n            country\n            pageRef\n            diagnostics\n            createdAt\n            handled\n            handledNote\n            authorPublicUid\n            authorHandle\n            spamScore\n            spamReasons\n            quarantined\n          }\n        }\n      }\n    "): typeof import('./graphql').FeedbackItemsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetFeedbackHandled($id: ID!, $handled: Boolean!, $note: String) {\n        setFeedbackHandled(id: $id, handled: $handled, note: $note)\n      }\n    "): typeof import('./graphql').SetFeedbackHandledDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetFeedbackQuarantined($id: ID!, $quarantined: Boolean!) {\n        setFeedbackQuarantined(id: $id, quarantined: $quarantined)\n      }\n    "): typeof import('./graphql').SetFeedbackQuarantinedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ModerationNotices($status: NoticeStatus, $first: Int, $offset: Int) {\n        moderationNotices(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ModerationNoticesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query NoticeDefaultValidUntil($kind: NoticeKind!, $validFrom: Date) {\n        noticeDefaultValidUntil(kind: $kind, validFrom: $validFrom)\n      }\n    "): typeof import('./graphql').NoticeDefaultValidUntilDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SaveNotice($input: NoticeInput!) {\n        saveNotice(input: $input) {\n          ...ModerationNoticeFields\n        }\n      }\n    "): typeof import('./graphql').SaveNoticeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation PublishNotice($id: ID!) {\n        publishNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    "): typeof import('./graphql').PublishNoticeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RejectNotice($id: ID!) {\n        rejectNotice(id: $id) {\n          ...ModerationNoticeFields\n        }\n      }\n    "): typeof import('./graphql').RejectNoticeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation WithdrawNotice($id: ID!, $reason: String!) {\n        withdrawNotice(id: $id, reason: $reason) {\n          ...ModerationNoticeFields\n        }\n      }\n    "): typeof import('./graphql').WithdrawNoticeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyProducts($first: Int, $offset: Int) {\n        myProducts(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyProductsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyStores($first: Int, $offset: Int) {\n        myStores(first: $first, offset: $offset) {\n          totalCount\n          items {\n            createdAt\n            publication {\n              ...PublicationStatusFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyStoresDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyObservations($first: Int, $offset: Int) {\n        myObservations(first: $first, offset: $offset) {\n          totalCount\n          items {\n            priceKind\n            priceAmount\n            unitPrice\n            currency\n            promoValidFrom\n            promoValidTo\n            observedAt\n            createdAt\n            converted {\n              ...ConvertedPriceFields\n            }\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyObservationsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyEdits($first: Int, $offset: Int) {\n        myEdits(first: $first, offset: $offset) {\n          totalCount\n          items {\n            recordType\n            updatedAt\n            changedFields\n            publication {\n              ...PublicationStatusFields\n            }\n            product {\n              ...ProductSummaryFields\n            }\n            store {\n              ...StoreFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyEditsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyReviews($first: Int, $offset: Int) {\n        myReviews(first: $first, offset: $offset) {\n          totalCount\n          items {\n            stars\n            text\n            createdAt\n            updatedAt\n            hidden\n            product {\n              ...ProductSummaryFields\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyReviewsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query SearchProducts(\n        $query: String!\n        $storeId: ID\n        $city: String\n        $categoryId: ID\n        $country: String\n        $sort: ProductSort\n        $first: Int\n        $offset: Int\n      ) {\n        searchProducts(\n          query: $query\n          storeId: $storeId\n          city: $city\n          categoryId: $categoryId\n          country: $country\n          sort: $sort\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...SearchItemFields\n          }\n        }\n      }\n    "): typeof import('./graphql').SearchProductsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query SearchFacets($country: String) {\n        searchFacets(country: $country) {\n          cities\n          stores {\n            ...StoreFields\n          }\n        }\n      }\n    "): typeof import('./graphql').SearchFacetsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n        }\n      }\n    "): typeof import('./graphql').ProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ProductLookupByCode($code: String!) {\n        productLookupByCode(code: $code) {\n          status\n          product {\n            ...ProductDetailFields\n          }\n          candidate {\n            code\n            name\n            # V jakém jazyce nabízený název doopravdy je — formulář podle toho upozorní,\n            # že zboží zatím český název nemá (docs/lokalizace.md).\n            nameLang\n            names {\n              lang\n              name\n              source\n              editedByMe\n            }\n            brandName\n            category {\n              id\n              name\n              slug\n              path\n            }\n            unitBase\n            netContentValue\n            netContentUom\n            image {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            images {\n              url\n              thumbnailUrl\n              kind\n              lang\n              attribution\n            }\n            sourceUrl\n            attribution\n          }\n        }\n      }\n    "): typeof import('./graphql').ProductLookupByCodeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ProductSuggestions($name: String, $storeId: ID, $first: Int) {\n        productSuggestions(name: $name, storeId: $storeId, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    "): typeof import('./graphql').ProductSuggestionsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Categories {\n        categories {\n          id\n          name\n          slug\n          path\n          sortOrder\n        }\n      }\n    "): typeof import('./graphql').CategoriesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateProduct($input: CreateProductInput!) {\n        createProduct(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    "): typeof import('./graphql').CreateProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateProductFromOff($input: CreateProductFromOffInput!) {\n        createProductFromOff(input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    "): typeof import('./graphql').CreateProductFromOffDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {\n        updateProduct(id: $id, input: $input) {\n          ...ProductDetailFields\n        }\n      }\n    "): typeof import('./graphql').UpdateProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RematchReceiptItem($productId: ID!, $targetId: ID!) {\n        rematchReceiptItem(productId: $productId, targetId: $targetId) {\n          product {\n            id\n            name\n          }\n          merged\n          votes\n          votesRequired\n        }\n      }\n    "): typeof import('./graphql').RematchReceiptItemDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation FlagProduct($recordId: ID!, $reason: String) {\n        flagRecord(recordType: PRODUCT, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    "): typeof import('./graphql').FlagProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation FlagReview($recordId: ID!, $reason: String) {\n        flagRecord(recordType: REVIEW, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    "): typeof import('./graphql').FlagReviewDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query PriceHistory($productId: ID!, $priceKind: PriceKind, $days: Int) {\n        priceHistory(productId: $productId, priceKind: $priceKind, days: $days) {\n          priceKind\n          days\n          currency\n          displayCurrency\n          rateAttribution\n          store {\n            ...StoreFields\n          }\n          points {\n            day\n            priceAmount\n            unitPrice\n            nObs\n            storeCount\n            convertedUnitPrice\n            convertedPriceAmount\n          }\n        }\n      }\n    "): typeof import('./graphql').PriceHistoryDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RateProduct($productId: ID!, $stars: Int!) {\n        rateProduct(productId: $productId, stars: $stars) {\n          average\n          count\n        }\n      }\n    "): typeof import('./graphql').RateProductDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ProductReviews($productId: ID!, $first: Int, $offset: Int) {\n        productReviews(productId: $productId, first: $first, offset: $offset) {\n          totalCount\n          hasMore\n          loginRequired\n          items {\n            ...ProductReviewFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ProductReviewsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SaveProductReviewText($productId: ID!, $text: String!) {\n        saveProductReviewText(productId: $productId, text: $text) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    "): typeof import('./graphql').SaveProductReviewTextDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeleteProductReviewText($productId: ID!) {\n        deleteProductReviewText(productId: $productId) {\n          stars\n          text\n          updatedAt\n        }\n      }\n    "): typeof import('./graphql').DeleteProductReviewTextDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SubmitObservations($input: SubmitObservationsInput!) {\n        submitObservations(input: $input) {\n          id\n          priceAmount\n          currency\n          unitPrice\n          priceKind\n          quantityBasis\n          promoValidFrom\n          promoValidTo\n          observedAt\n          status\n        }\n      }\n    "): typeof import('./graphql').SubmitObservationsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ReceiptListFields on Receipt {\n    id\n    processingStatus\n    reviewStatus\n    createdAt\n    processedAt\n    purchasedAt\n    storeNameRaw\n    totalAmount\n    currency\n    store {\n      ...StoreFields\n    }\n    unseen\n    imagesDeletedAt\n    lineCounts {\n      total\n      unmatched\n      suggested\n      matched\n      ignored\n    }\n  }\n"): typeof import('./graphql').ReceiptListFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n  }\n"): typeof import('./graphql').ReceiptLineFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ReceiptDetailFields on Receipt {\n    ...ReceiptListFields\n    storeAddressRaw\n    storeIcoRaw\n    # Kontrolní součet workeru — řídí jen upozornění nad seznamem řádků (receipt-status.ts, sumCheck).\n    sumStatus\n    computedTotal\n    loyaltyCardUsed\n    suggestedStore {\n      ...StoreFields\n    }\n    imagePaths\n    lines {\n      ...ReceiptLineFields\n    }\n  }\n"): typeof import('./graphql').ReceiptDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ReceiptSummary {\n        receiptSummary {\n          unseenCount\n          consentVersion\n        }\n      }\n    "): typeof import('./graphql').ReceiptSummaryDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyReceipts($first: Int, $offset: Int, $filter: ReceiptListFilter) {\n        myReceipts(first: $first, offset: $offset, filter: $filter) {\n          items {\n            ...ReceiptListFields\n          }\n          totalCount\n          hasMore\n          filterCounts {\n            all\n            toReview\n            processing\n            done\n            failed\n          }\n        }\n      }\n    "): typeof import('./graphql').MyReceiptsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Receipt($id: ID!) {\n        receipt(id: $id) {\n          ...ReceiptDetailFields\n        }\n      }\n    "): typeof import('./graphql').ReceiptDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ReceiptLineSuggestions($lineId: ID!, $query: String, $first: Int) {\n        receiptLineSuggestions(lineId: $lineId, query: $query, first: $first) {\n          ...ProductSummaryFields\n        }\n      }\n    "): typeof import('./graphql').ReceiptLineSuggestionsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ReceiptLineProductDefaults($lineId: ID!) {\n        receiptLineProductDefaults(lineId: $lineId) {\n          name\n          code\n          category {\n            id\n          }\n          categorySource\n          netContentValue\n          netContentUom\n          isVariableWeight\n          netContentSource\n        }\n      }\n    "): typeof import('./graphql').ReceiptLineProductDefaultsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateReceiptHeader($id: ID!, $storeId: ID, $purchasedAt: DateTime) {\n        updateReceiptHeader(id: $id, storeId: $storeId, purchasedAt: $purchasedAt) {\n          ...ReceiptDetailFields\n        }\n      }\n    "): typeof import('./graphql').UpdateReceiptHeaderDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetReceiptLoyaltyCard($id: ID!, $used: Boolean) {\n        setReceiptLoyaltyCard(id: $id, used: $used) {\n          ...ReceiptDetailFields\n        }\n      }\n    "): typeof import('./graphql').SetReceiptLoyaltyCardDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation MatchReceiptLine($lineId: ID!, $productId: ID!, $newProduct: Boolean) {\n        matchReceiptLine(lineId: $lineId, productId: $productId, newProduct: $newProduct) {\n          ...ReceiptLineFields\n        }\n      }\n    "): typeof import('./graphql').MatchReceiptLineDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation IgnoreReceiptLine($lineId: ID!) {\n        ignoreReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    "): typeof import('./graphql').IgnoreReceiptLineDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UnmatchReceiptLine($lineId: ID!) {\n        unmatchReceiptLine(lineId: $lineId) {\n          ...ReceiptLineFields\n        }\n      }\n    "): typeof import('./graphql').UnmatchReceiptLineDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation ConfirmReceiptLines($receiptId: ID!, $lineIds: [ID!]!, $publishUnmatched: Boolean) {\n        confirmReceiptLines(\n          receiptId: $receiptId\n          lineIds: $lineIds\n          publishUnmatched: $publishUnmatched\n        ) {\n          receipt {\n            ...ReceiptDetailFields\n          }\n          confirmed\n          skipped {\n            ...ReceiptLineFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ConfirmReceiptLinesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation MarkReceiptSeen($id: ID!) {\n        markReceiptSeen(id: $id) {\n          id\n          unseen\n        }\n      }\n    "): typeof import('./graphql').MarkReceiptSeenDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeleteReceipt($id: ID!) {\n        deleteReceipt(id: $id)\n      }\n    "): typeof import('./graphql').DeleteReceiptDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query NearbyStores($lat: Float!, $lon: Float!, $radiusKm: Float) {\n        nearbyStores(lat: $lat, lon: $lon, radiusKm: $radiusKm) {\n          ...StoreFields\n        }\n      }\n    "): typeof import('./graphql').NearbyStoresDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query SearchStores($query: String, $city: String, $first: Int) {\n        searchStores(query: $query, city: $city, first: $first) {\n          totalCount\n          hasMore\n          items {\n            ...StoreFields\n          }\n        }\n      }\n    "): typeof import('./graphql').SearchStoresDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Store($id: ID!) {\n        store(id: $id) {\n          ...StoreDetailFields\n        }\n      }\n    "): typeof import('./graphql').StoreDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateStore($input: CreateStoreInput!) {\n        createStore(input: $input) {\n          ...StoreFields\n        }\n      }\n    "): typeof import('./graphql').CreateStoreDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateStore($id: ID!, $input: UpdateStoreInput!) {\n        updateStore(id: $id, input: $input) {\n          ...StoreFields\n        }\n      }\n    "): typeof import('./graphql').UpdateStoreDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation FlagStore($recordId: ID!, $reason: String) {\n        flagRecord(recordType: STORE, recordId: $recordId, reason: $reason) {\n          flagCount\n          hidden\n        }\n      }\n    "): typeof import('./graphql').FlagStoreDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query OsmStoresAtAddress(\n        $name: String\n        $street: String\n        $city: String!\n        $postalCode: String\n        $country: String\n      ) {\n        osmStoresAtAddress(\n          name: $name\n          street: $street\n          city: $city\n          postalCode: $postalCode\n          country: $country\n        ) {\n          status\n          attribution\n          candidates {\n            name\n            street\n            city\n            postalCode\n            country\n            lat\n            lon\n            osmRef\n            brand\n          }\n        }\n      }\n    "): typeof import('./graphql').OsmStoresAtAddressDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query GeocodeAddress($street: String, $city: String!, $postalCode: String, $country: String) {\n        geocodeAddress(street: $street, city: $city, postalCode: $postalCode, country: $country) {\n          attribution\n          candidates {\n            lat\n            lon\n            displayName\n            osmRef\n          }\n        }\n      }\n    "): typeof import('./graphql').GeocodeAddressDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ReverseGeocode($lat: Float!, $lon: Float!) {\n        reverseGeocode(lat: $lat, lon: $lon) {\n          status\n          street\n          city\n          postalCode\n          country\n          osmRef\n          attribution\n        }\n      }\n    "): typeof import('./graphql').ReverseGeocodeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n        }\n      }\n    "): typeof import('./graphql').ChainsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    "): typeof import('./graphql').CompanyByIcoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    "): typeof import('./graphql').MeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetLocale($locale: String!, $country: String) {\n        setLocale(locale: $locale, country: $country) {\n          locale\n          country\n        }\n      }\n    "): typeof import('./graphql').SetLocaleDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateProfile($input: UpdateProfileInput!) {\n        updateProfile(input: $input) {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    "): typeof import('./graphql').UpdateProfileDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeleteAvatar {\n        deleteAvatar {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    "): typeof import('./graphql').DeleteAvatarDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
