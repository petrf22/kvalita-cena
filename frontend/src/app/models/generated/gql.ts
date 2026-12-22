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
    "\n  fragment AdminChainFields on AdminRetailChain {\n    id\n    externalId\n    name\n    country\n    category\n    format\n    owner\n    status\n    storeCount\n    storeCountQualifier\n    storeCountAsOf\n    aliases\n    note\n    verified\n    sourceUrl\n    hidden\n    lockedFields\n    version\n  }\n": typeof types.AdminChainFieldsFragmentDoc,
    "\n      query AdminChains(\n        $query: String\n        $country: String\n        $status: ChainStatus\n        $hidden: Boolean\n        $first: Int\n        $offset: Int\n      ) {\n        adminChains(\n          query: $query\n          country: $country\n          status: $status\n          hidden: $hidden\n          first: $first\n          offset: $offset\n        ) {\n          total\n          items {\n            ...AdminChainFields\n          }\n        }\n      }\n    ": typeof types.AdminChainsDocument,
    "\n      mutation CreateChain($country: String!, $input: RetailChainInput!) {\n        createChain(country: $country, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    ": typeof types.CreateChainDocument,
    "\n      mutation UpdateChain($id: ID!, $version: Int!, $input: RetailChainInput!) {\n        updateChain(id: $id, version: $version, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    ": typeof types.UpdateChainDocument,
    "\n      mutation SetChainHidden($id: ID!, $hidden: Boolean!) {\n        setChainHidden(id: $id, hidden: $hidden) {\n          ...AdminChainFields\n        }\n      }\n    ": typeof types.SetChainHiddenDocument,
    "\n  fragment AdminFeedbackThreadFields on AdminFeedbackThread {\n    id\n    type\n    subject\n    status\n    authorPseudonym\n    createdAt\n    lastActivityAt\n    closedAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n      internal\n      hidden\n    }\n    authorBlock {\n      reason\n      until\n      createdAt\n    }\n  }\n": typeof types.AdminFeedbackThreadFieldsFragmentDoc,
    "\n      query AdminFeedbackThreads(\n        $type: FeedbackThreadType\n        $status: FeedbackThreadStatus\n        $first: Int\n        $offset: Int\n      ) {\n        adminFeedbackThreads(type: $type, status: $status, first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            authorPseudonym\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadTotal\n        }\n      }\n    ": typeof types.AdminFeedbackThreadsDocument,
    "\n      query AdminFeedbackUnreadCount {\n        adminFeedbackUnreadCount\n      }\n    ": typeof types.AdminFeedbackUnreadCountDocument,
    "\n      query AdminFeedbackThread($id: ID!) {\n        adminFeedbackThread(id: $id) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.AdminFeedbackThreadDocument,
    "\n      query FeedbackRatings($first: Int, $offset: Int) {\n        feedbackRatings(first: $first, offset: $offset) {\n          items {\n            id\n            value\n            comment\n            clientKind\n            appVersion\n            createdAt\n          }\n          totalCount\n          hasMore\n          upCount\n          downCount\n        }\n      }\n    ": typeof types.FeedbackRatingsDocument,
    "\n      mutation AdminReplyFeedback($id: ID!, $body: String!) {\n        adminReplyFeedback(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.AdminReplyFeedbackDocument,
    "\n      mutation AdminAddFeedbackNote($id: ID!, $body: String!) {\n        adminAddFeedbackNote(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.AdminAddFeedbackNoteDocument,
    "\n      mutation SetFeedbackThreadStatus($id: ID!, $status: FeedbackThreadStatus!) {\n        setFeedbackThreadStatus(id: $id, status: $status) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.SetFeedbackThreadStatusDocument,
    "\n      mutation SetFeedbackMessageHidden($id: ID!, $hidden: Boolean!) {\n        setFeedbackMessageHidden(id: $id, hidden: $hidden) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.SetFeedbackMessageHiddenDocument,
    "\n      mutation BlockFeedbackUser($threadId: ID!, $reason: String!, $until: DateTime) {\n        blockFeedbackUser(threadId: $threadId, reason: $reason, until: $until) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.BlockFeedbackUserDocument,
    "\n      mutation UnblockFeedbackUser($threadId: ID!) {\n        unblockFeedbackUser(threadId: $threadId) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": typeof types.UnblockFeedbackUserDocument,
    "\n      query AdminFeedbackBlocks {\n        adminFeedbackBlocks {\n          id\n          authorPseudonym\n          reason\n          until\n          createdAt\n        }\n      }\n    ": typeof types.AdminFeedbackBlocksDocument,
    "\n      mutation RemoveFeedbackBlock($id: ID!) {\n        removeFeedbackBlock(id: $id)\n      }\n    ": typeof types.RemoveFeedbackBlockDocument,
    "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    ": typeof types.CountriesDocument,
    "\n  fragment FeedbackThreadDetailFields on FeedbackThreadDetail {\n    id\n    type\n    subject\n    status\n    createdAt\n    lastActivityAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n    }\n    canReply\n  }\n": typeof types.FeedbackThreadDetailFieldsFragmentDoc,
    "\n      query FeedbackUnreadCount {\n        feedbackUnreadCount\n      }\n    ": typeof types.FeedbackUnreadCountDocument,
    "\n        query FeedbackSettings {\n          feedbackSettings {\n            githubIssuesUrl\n            minSubjectLength\n            maxSubjectLength\n            maxBodyLength\n            maxRatingCommentLength\n            promptAfterUses\n            promptAfterDays\n            promptSnoozeDays\n            promptMaxDismissals\n          }\n        }\n      ": typeof types.FeedbackSettingsDocument,
    "\n      query MyFeedbackThreads($first: Int, $offset: Int) {\n        myFeedbackThreads(first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadCount\n          canWrite\n        }\n      }\n    ": typeof types.MyFeedbackThreadsDocument,
    "\n      query MyFeedbackThread($id: ID!) {\n        myFeedbackThread(id: $id) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": typeof types.MyFeedbackThreadDocument,
    "\n      mutation CreateFeedbackThread($input: CreateFeedbackThreadInput!) {\n        createFeedbackThread(input: $input) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": typeof types.CreateFeedbackThreadDocument,
    "\n      mutation ReplyFeedbackThread($id: ID!, $body: String!) {\n        replyFeedbackThread(id: $id, body: $body) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": typeof types.ReplyFeedbackThreadDocument,
    "\n      mutation DeleteFeedbackThread($id: ID!) {\n        deleteFeedbackThread(id: $id)\n      }\n    ": typeof types.DeleteFeedbackThreadDocument,
    "\n      mutation SubmitFeedbackRating(\n        $value: FeedbackRatingValue!\n        $comment: String\n        $appVersion: String\n      ) {\n        submitFeedbackRating(value: $value, comment: $comment, appVersion: $appVersion)\n      }\n    ": typeof types.SubmitFeedbackRatingDocument,
    "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    ": typeof types.FxInfoDocument,
    "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n": typeof types.StoreFieldsFragmentDoc,
    "\n  fragment PhotoFields on Photo {\n    id\n    url\n    thumbnailUrl\n    width\n    height\n    caption\n    mine\n    hidden\n    attribution\n    kind\n    lang\n  }\n": typeof types.PhotoFieldsFragmentDoc,
    "\n  fragment ProfileFields on Profile {\n    firstName\n    lastName\n    phone\n    contactEmail\n    loginEmail\n    visibility\n    visibleFields {\n      field\n      audience\n    }\n    avatar {\n      ...PhotoFields\n    }\n  }\n": typeof types.ProfileFieldsFragmentDoc,
    "\n  fragment StoreDetailFields on Store {\n    ...StoreFields\n    photos {\n      ...PhotoFields\n    }\n  }\n": typeof types.StoreDetailFieldsFragmentDoc,
    "\n  fragment ConvertedPriceFields on ConvertedPrice {\n    amount\n    currency\n    rateDate\n  }\n": typeof types.ConvertedPriceFieldsFragmentDoc,
    "\n  fragment PriceCurrentFields on PriceCurrent {\n    store {\n      ...StoreFields\n    }\n    priceKind\n    unitPrice\n    priceAmount\n    currency\n    nObs\n    nEff\n    lastObservedAt\n    confidence\n    converted {\n      ...ConvertedPriceFields\n    }\n    promoValidTo\n  }\n": typeof types.PriceCurrentFieldsFragmentDoc,
    "\n  fragment ProductNoticeFields on ProductNotice {\n    id\n    kind\n    sentiment\n    severity\n    # Jazyk vráceného shrnutí — server vrací překlad do jazyka appky, pokud existuje; jinak\n    # se u textu ukáže, v jakém jazyce je.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    # Jazyk originální stránky zdroje — v jiném jazyce appky karta nabídne překlad prohlížečem.\n    sourceLang\n    # Země zdroje (ISO kód, EU = celoevropský zdroj) a úřední zdroj — úřední nález se\n    # zveřejňuje sám, takže patička karty nesmí tvrdit, že ho zveřejnil moderátor.\n    country\n    official\n    sourcePublishedAt\n    validFrom\n    validUntil\n    publishedAt\n    links {\n      id\n      # Šarže / datum minimální trvanlivosti přesně podle zdroje; null = celé zboží.\n      lotText\n      # Vazba na zboží, i když ho čtenář nevidí (product pak null) — „jen řetězec\" je bez něj.\n      hasProduct\n      # Vazba s řetězcem = týká se jen jeho prodejen.\n      chain {\n        id\n        name\n        country\n      }\n      product {\n        id\n        name\n        photos {\n          id\n          thumbnailUrl\n        }\n        externalImage {\n          thumbnailUrl\n          attribution\n        }\n      }\n    }\n  }\n": typeof types.ProductNoticeFieldsFragmentDoc,
    "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Stejné pole jako v ProductSummaryFields — detail se místy předává jako souhrn (výsledek\n    # lookupByCode v nabídce párování), a ten ikonku upozornění nese vždy.\n    noticeBadge {\n      sentiment\n      severity\n    }\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n": typeof types.ProductFieldsFragmentDoc,
    "\n  fragment PriceAnnouncementFields on PriceAnnouncement {\n    id\n    chain {\n      id\n      name\n      country\n    }\n    priceAmount\n    currency\n    priceKind\n    quantityBasis\n    multibuyQty\n    multibuyTotal\n    regularPrice\n    unitPrice\n    converted {\n      ...ConvertedPriceFields\n    }\n    validFrom\n    validTo\n  }\n": typeof types.PriceAnnouncementFieldsFragmentDoc,
    "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n    # Aktivní upozornění (stažení z prodeje, nález úřadu, test, ocenění) — pořadí určuje server:\n    # HIGH, negativní, nejnovější. Karty nad cenami na detailu, výrazné upozornění u skenu EANu.\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n": typeof types.ProductDetailFieldsFragmentDoc,
    "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n    # Ikonka u miniatury (shared/notice-badge.ts) — nejzávažnější aktivní upozornění, null = žádné.\n    # Jen sentiment a závažnost; text upozornění se tahá až tam, kde se čte (detail, sken EANu).\n    noticeBadge {\n      sentiment\n      severity\n    }\n  }\n": typeof types.ProductSummaryFieldsFragmentDoc,
    "\n  fragment PublicationStatusFields on PublicationStatus {\n    state\n    confirmationsReceived\n    confirmationsRequired\n    verified\n  }\n": typeof types.PublicationStatusFieldsFragmentDoc,
    "\n  fragment ProductReviewFields on ProductReview {\n    id\n    stars\n    text\n    authorPublicUid\n    authorName\n    createdAt\n    updatedAt\n    mine\n  }\n": typeof types.ProductReviewFieldsFragmentDoc,
    "\n  fragment SearchItemFields on ProductSearchItem {\n    product {\n      ...ProductSummaryFields\n    }\n    observationCount\n    bestPrice\n    bestUnitPrice\n    currency\n    bestPriceObservations\n    lastObservedAt\n    qualityAverage\n    qualityCount\n    converted {\n      ...ConvertedPriceFields\n    }\n    convertedUnit {\n      ...ConvertedPriceFields\n    }\n    cheapestStore {\n      ...StoreFields\n    }\n  }\n": typeof types.SearchItemFieldsFragmentDoc,
    "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    # Jazyk titulku a textu níž; ostatní jazyky jsou v translations.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    sourceLang\n    sourcePublishedAt\n    country\n    category {\n      id\n      name\n    }\n    # Úřední zdroj smí být zveřejněný i bez vazby; autoPublished = zveřejnil ho agent sám.\n    official\n    autoPublished\n    translations {\n      lang\n      title\n      body\n      machineTranslated\n    }\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      # Jak vazba vznikla (přesný EAN, značka a model, podobný název, moderátor).\n      matchMethod\n      lotText\n      chain {\n        id\n        name\n        chainType\n        country\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n": typeof types.ModerationNoticeFieldsFragmentDoc,
    "\n  fragment LeafletSummaryFields on LeafletSummary {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    title\n    validFrom\n    validTo\n    status\n    pageCount\n    itemCount\n    pendingCount\n    approvedCount\n    sourceName\n    originalName\n    createdAt\n    lastError\n  }\n": typeof types.LeafletSummaryFieldsFragmentDoc,
    "\n  fragment LeafletItemFields on LeafletItem {\n    id\n    pageNo\n    seq\n    bbox {\n      x\n      y\n      w\n      h\n    }\n    rawText\n    name\n    brand\n    netContentValue\n    netContentUom\n    variableWeight\n    quantityBasis\n    priceAmount\n    regularPrice\n    priceKind\n    multibuyQty\n    multibuyTotal\n    validFrom\n    validTo\n    confidence\n    candidates {\n      score\n      product {\n        ...ProductSummaryFields\n        netContentUom\n      }\n    }\n    product {\n      ...ProductSummaryFields\n      netContentUom\n    }\n    createProduct\n    category {\n      id\n      name\n    }\n    status\n    announcementId\n  }\n": typeof types.LeafletItemFieldsFragmentDoc,
    "\n  fragment LeafletDetailFields on LeafletDetail {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    country\n    title\n    validFrom\n    validTo\n    status\n    currency\n    pages {\n      pageNo\n      width\n      height\n      url\n    }\n    items {\n      ...LeafletItemFields\n    }\n    sourceName\n    originalName\n    originalUrl\n    createdAt\n    processedAt\n    rejectReason\n    lastError\n    attempts\n  }\n": typeof types.LeafletDetailFieldsFragmentDoc,
    "\n      query ModerationLeaflets($status: LeafletStatus, $first: Int, $offset: Int) {\n        moderationLeaflets(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...LeafletSummaryFields\n          }\n        }\n      }\n    ": typeof types.ModerationLeafletsDocument,
    "\n      query ModerationLeaflet($id: ID!) {\n        moderationLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": typeof types.ModerationLeafletDocument,
    "\n        query LeafletSettings {\n          leafletSettings {\n            bulkApproveMinConfidence\n            maxFileMb\n          }\n        }\n      ": typeof types.LeafletSettingsDocument,
    "\n      mutation UpdateLeafletHeader($id: ID!, $input: LeafletHeaderInput!) {\n        updateLeafletHeader(id: $id, input: $input) {\n          ...LeafletDetailFields\n        }\n      }\n    ": typeof types.UpdateLeafletHeaderDocument,
    "\n      mutation UpdateLeafletItem($id: ID!, $input: LeafletItemInput!) {\n        updateLeafletItem(id: $id, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    ": typeof types.UpdateLeafletItemDocument,
    "\n      mutation AddLeafletItem($leafletId: ID!, $input: LeafletItemInput!) {\n        addLeafletItem(leafletId: $leafletId, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    ": typeof types.AddLeafletItemDocument,
    "\n      mutation SetLeafletItemsStatus($ids: [ID!]!, $status: LeafletItemStatus!) {\n        setLeafletItemsStatus(ids: $ids, status: $status) {\n          ...LeafletItemFields\n        }\n      }\n    ": typeof types.SetLeafletItemsStatusDocument,
    "\n      mutation ApproveLeaflet($id: ID!) {\n        approveLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": typeof types.ApproveLeafletDocument,
    "\n      mutation RejectLeaflet($id: ID!, $reason: String!) {\n        rejectLeaflet(id: $id, reason: $reason) {\n          ...LeafletDetailFields\n        }\n      }\n    ": typeof types.RejectLeafletDocument,
    "\n      mutation RequeueLeaflet($id: ID!) {\n        requeueLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": typeof types.RequeueLeafletDocument,
    "\n      mutation WithdrawPriceAnnouncement($id: ID!, $reason: String!) {\n        withdrawPriceAnnouncement(id: $id, reason: $reason)\n      }\n    ": typeof types.WithdrawPriceAnnouncementDocument,
    "\n      query LeafletProductSuggestions($name: String, $first: Int) {\n        productSuggestions(name: $name, first: $first) {\n          ...ProductSummaryFields\n          netContentUom\n        }\n      }\n    ": typeof types.LeafletProductSuggestionsDocument,
    "\n  fragment LeafletSourceFields on LeafletSource {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    name\n    fetchKind\n    url\n    linkPattern\n    allowedHosts\n    enabled\n    checkIntervalHours\n    lastCheckedAt\n    lastError\n    termsNote\n  }\n": typeof types.LeafletSourceFieldsFragmentDoc,
    "\n      query LeafletSources {\n        leafletSources {\n          ...LeafletSourceFields\n        }\n      }\n    ": typeof types.LeafletSourcesDocument,
    "\n      mutation CreateLeafletSource($input: LeafletSourceInput!) {\n        createLeafletSource(input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    ": typeof types.CreateLeafletSourceDocument,
    "\n      mutation UpdateLeafletSource($id: ID!, $input: LeafletSourceInput!) {\n        updateLeafletSource(id: $id, input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    ": typeof types.UpdateLeafletSourceDocument,
    "\n      mutation DeleteLeafletSource($id: ID!) {\n        deleteLeafletSource(id: $id)\n      }\n    ": typeof types.DeleteLeafletSourceDocument,
    "\n      mutation CheckLeafletSourceNow($id: ID!) {\n        checkLeafletSourceNow(id: $id) {\n          ...LeafletSourceFields\n        }\n      }\n    ": typeof types.CheckLeafletSourceNowDocument,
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
    "\n      query ModerationNotices(\n        $status: NoticeStatus\n        $first: Int\n        $offset: Int\n        $withSuggestedLinks: Boolean\n      ) {\n        moderationNotices(\n          status: $status\n          first: $first\n          offset: $offset\n          withSuggestedLinks: $withSuggestedLinks\n        ) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    ": typeof types.ModerationNoticesDocument,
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
    "\n      query ProductNotices(\n        $kind: NoticeKind\n        $sentiment: NoticeSentiment\n        $countries: [String!]\n        $categories: [String!]\n        $first: Int\n        $offset: Int\n      ) {\n        productNotices(\n          kind: $kind\n          sentiment: $sentiment\n          countries: $countries\n          categories: $categories\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    ": typeof types.ProductNoticesDocument,
    "\n      query MyNoticeMatches($categories: [String!]) {\n        myNoticeMatches(categories: $categories) {\n          matchedAt\n          notice {\n            ...ProductNoticeFields\n          }\n          product {\n            id\n            name\n            photos {\n              id\n              thumbnailUrl\n            }\n            externalImage {\n              thumbnailUrl\n              attribution\n            }\n          }\n        }\n      }\n    ": typeof types.MyNoticeMatchesDocument,
    "\n      query NewNoticeMatches($since: DateTime, $categories: [String!]) {\n        myNoticeMatches(since: $since, categories: $categories) {\n          matchedAt\n          notice {\n            id\n          }\n        }\n      }\n    ": typeof types.NewNoticeMatchesDocument,
    "\n      query NoticesForProduct($id: ID!) {\n        product(id: $id) {\n          id\n          name\n          notices {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    ": typeof types.NoticesForProductDocument,
    "\n      query SearchProducts(\n        $query: String!\n        $storeId: ID\n        $city: String\n        $categoryId: ID\n        $country: String\n        $sort: ProductSort\n        $first: Int\n        $offset: Int\n      ) {\n        searchProducts(\n          query: $query\n          storeId: $storeId\n          city: $city\n          categoryId: $categoryId\n          country: $country\n          sort: $sort\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...SearchItemFields\n          }\n        }\n      }\n    ": typeof types.SearchProductsDocument,
    "\n      query SearchFacets($country: String) {\n        searchFacets(country: $country) {\n          cities\n          stores {\n            ...StoreFields\n          }\n        }\n      }\n    ": typeof types.SearchFacetsDocument,
    "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n          announcements {\n            ...PriceAnnouncementFields\n          }\n        }\n      }\n    ": typeof types.ProductDocument,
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
    "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n    # Upozornění, která se týkají TOHOTO nákupu — server je filtruje podle data nákupu\n    # a řetězce účtenky (docs/upozorneni.md, „Vazby\"), klient nic nefiltruje. Ikonka řádku\n    # se proto bere odsud, ne z product.noticeBadge (ten neví nic o tomhle nákupu).\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n": typeof types.ReceiptLineFieldsFragmentDoc,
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
    "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n          country\n          aliases\n        }\n      }\n    ": typeof types.ChainsDocument,
    "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    ": typeof types.CompanyByIcoDocument,
    "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          admin\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.MeDocument,
    "\n      mutation SetLocale($locale: String!, $country: String, $initialCountry: String) {\n        setLocale(locale: $locale, country: $country, initialCountry: $initialCountry) {\n          country\n        }\n      }\n    ": typeof types.SetLocaleDocument,
    "\n      mutation UpdateProfile($input: UpdateProfileInput!) {\n        updateProfile(input: $input) {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.UpdateProfileDocument,
    "\n      mutation DeleteAvatar {\n        deleteAvatar {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": typeof types.DeleteAvatarDocument,
};
const documents: Documents = {
    "\n  fragment AdminChainFields on AdminRetailChain {\n    id\n    externalId\n    name\n    country\n    category\n    format\n    owner\n    status\n    storeCount\n    storeCountQualifier\n    storeCountAsOf\n    aliases\n    note\n    verified\n    sourceUrl\n    hidden\n    lockedFields\n    version\n  }\n": types.AdminChainFieldsFragmentDoc,
    "\n      query AdminChains(\n        $query: String\n        $country: String\n        $status: ChainStatus\n        $hidden: Boolean\n        $first: Int\n        $offset: Int\n      ) {\n        adminChains(\n          query: $query\n          country: $country\n          status: $status\n          hidden: $hidden\n          first: $first\n          offset: $offset\n        ) {\n          total\n          items {\n            ...AdminChainFields\n          }\n        }\n      }\n    ": types.AdminChainsDocument,
    "\n      mutation CreateChain($country: String!, $input: RetailChainInput!) {\n        createChain(country: $country, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    ": types.CreateChainDocument,
    "\n      mutation UpdateChain($id: ID!, $version: Int!, $input: RetailChainInput!) {\n        updateChain(id: $id, version: $version, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    ": types.UpdateChainDocument,
    "\n      mutation SetChainHidden($id: ID!, $hidden: Boolean!) {\n        setChainHidden(id: $id, hidden: $hidden) {\n          ...AdminChainFields\n        }\n      }\n    ": types.SetChainHiddenDocument,
    "\n  fragment AdminFeedbackThreadFields on AdminFeedbackThread {\n    id\n    type\n    subject\n    status\n    authorPseudonym\n    createdAt\n    lastActivityAt\n    closedAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n      internal\n      hidden\n    }\n    authorBlock {\n      reason\n      until\n      createdAt\n    }\n  }\n": types.AdminFeedbackThreadFieldsFragmentDoc,
    "\n      query AdminFeedbackThreads(\n        $type: FeedbackThreadType\n        $status: FeedbackThreadStatus\n        $first: Int\n        $offset: Int\n      ) {\n        adminFeedbackThreads(type: $type, status: $status, first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            authorPseudonym\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadTotal\n        }\n      }\n    ": types.AdminFeedbackThreadsDocument,
    "\n      query AdminFeedbackUnreadCount {\n        adminFeedbackUnreadCount\n      }\n    ": types.AdminFeedbackUnreadCountDocument,
    "\n      query AdminFeedbackThread($id: ID!) {\n        adminFeedbackThread(id: $id) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.AdminFeedbackThreadDocument,
    "\n      query FeedbackRatings($first: Int, $offset: Int) {\n        feedbackRatings(first: $first, offset: $offset) {\n          items {\n            id\n            value\n            comment\n            clientKind\n            appVersion\n            createdAt\n          }\n          totalCount\n          hasMore\n          upCount\n          downCount\n        }\n      }\n    ": types.FeedbackRatingsDocument,
    "\n      mutation AdminReplyFeedback($id: ID!, $body: String!) {\n        adminReplyFeedback(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.AdminReplyFeedbackDocument,
    "\n      mutation AdminAddFeedbackNote($id: ID!, $body: String!) {\n        adminAddFeedbackNote(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.AdminAddFeedbackNoteDocument,
    "\n      mutation SetFeedbackThreadStatus($id: ID!, $status: FeedbackThreadStatus!) {\n        setFeedbackThreadStatus(id: $id, status: $status) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.SetFeedbackThreadStatusDocument,
    "\n      mutation SetFeedbackMessageHidden($id: ID!, $hidden: Boolean!) {\n        setFeedbackMessageHidden(id: $id, hidden: $hidden) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.SetFeedbackMessageHiddenDocument,
    "\n      mutation BlockFeedbackUser($threadId: ID!, $reason: String!, $until: DateTime) {\n        blockFeedbackUser(threadId: $threadId, reason: $reason, until: $until) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.BlockFeedbackUserDocument,
    "\n      mutation UnblockFeedbackUser($threadId: ID!) {\n        unblockFeedbackUser(threadId: $threadId) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    ": types.UnblockFeedbackUserDocument,
    "\n      query AdminFeedbackBlocks {\n        adminFeedbackBlocks {\n          id\n          authorPseudonym\n          reason\n          until\n          createdAt\n        }\n      }\n    ": types.AdminFeedbackBlocksDocument,
    "\n      mutation RemoveFeedbackBlock($id: ID!) {\n        removeFeedbackBlock(id: $id)\n      }\n    ": types.RemoveFeedbackBlockDocument,
    "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    ": types.CountriesDocument,
    "\n  fragment FeedbackThreadDetailFields on FeedbackThreadDetail {\n    id\n    type\n    subject\n    status\n    createdAt\n    lastActivityAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n    }\n    canReply\n  }\n": types.FeedbackThreadDetailFieldsFragmentDoc,
    "\n      query FeedbackUnreadCount {\n        feedbackUnreadCount\n      }\n    ": types.FeedbackUnreadCountDocument,
    "\n        query FeedbackSettings {\n          feedbackSettings {\n            githubIssuesUrl\n            minSubjectLength\n            maxSubjectLength\n            maxBodyLength\n            maxRatingCommentLength\n            promptAfterUses\n            promptAfterDays\n            promptSnoozeDays\n            promptMaxDismissals\n          }\n        }\n      ": types.FeedbackSettingsDocument,
    "\n      query MyFeedbackThreads($first: Int, $offset: Int) {\n        myFeedbackThreads(first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadCount\n          canWrite\n        }\n      }\n    ": types.MyFeedbackThreadsDocument,
    "\n      query MyFeedbackThread($id: ID!) {\n        myFeedbackThread(id: $id) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": types.MyFeedbackThreadDocument,
    "\n      mutation CreateFeedbackThread($input: CreateFeedbackThreadInput!) {\n        createFeedbackThread(input: $input) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": types.CreateFeedbackThreadDocument,
    "\n      mutation ReplyFeedbackThread($id: ID!, $body: String!) {\n        replyFeedbackThread(id: $id, body: $body) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    ": types.ReplyFeedbackThreadDocument,
    "\n      mutation DeleteFeedbackThread($id: ID!) {\n        deleteFeedbackThread(id: $id)\n      }\n    ": types.DeleteFeedbackThreadDocument,
    "\n      mutation SubmitFeedbackRating(\n        $value: FeedbackRatingValue!\n        $comment: String\n        $appVersion: String\n      ) {\n        submitFeedbackRating(value: $value, comment: $comment, appVersion: $appVersion)\n      }\n    ": types.SubmitFeedbackRatingDocument,
    "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    ": types.FxInfoDocument,
    "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n": types.StoreFieldsFragmentDoc,
    "\n  fragment PhotoFields on Photo {\n    id\n    url\n    thumbnailUrl\n    width\n    height\n    caption\n    mine\n    hidden\n    attribution\n    kind\n    lang\n  }\n": types.PhotoFieldsFragmentDoc,
    "\n  fragment ProfileFields on Profile {\n    firstName\n    lastName\n    phone\n    contactEmail\n    loginEmail\n    visibility\n    visibleFields {\n      field\n      audience\n    }\n    avatar {\n      ...PhotoFields\n    }\n  }\n": types.ProfileFieldsFragmentDoc,
    "\n  fragment StoreDetailFields on Store {\n    ...StoreFields\n    photos {\n      ...PhotoFields\n    }\n  }\n": types.StoreDetailFieldsFragmentDoc,
    "\n  fragment ConvertedPriceFields on ConvertedPrice {\n    amount\n    currency\n    rateDate\n  }\n": types.ConvertedPriceFieldsFragmentDoc,
    "\n  fragment PriceCurrentFields on PriceCurrent {\n    store {\n      ...StoreFields\n    }\n    priceKind\n    unitPrice\n    priceAmount\n    currency\n    nObs\n    nEff\n    lastObservedAt\n    confidence\n    converted {\n      ...ConvertedPriceFields\n    }\n    promoValidTo\n  }\n": types.PriceCurrentFieldsFragmentDoc,
    "\n  fragment ProductNoticeFields on ProductNotice {\n    id\n    kind\n    sentiment\n    severity\n    # Jazyk vráceného shrnutí — server vrací překlad do jazyka appky, pokud existuje; jinak\n    # se u textu ukáže, v jakém jazyce je.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    # Jazyk originální stránky zdroje — v jiném jazyce appky karta nabídne překlad prohlížečem.\n    sourceLang\n    # Země zdroje (ISO kód, EU = celoevropský zdroj) a úřední zdroj — úřední nález se\n    # zveřejňuje sám, takže patička karty nesmí tvrdit, že ho zveřejnil moderátor.\n    country\n    official\n    sourcePublishedAt\n    validFrom\n    validUntil\n    publishedAt\n    links {\n      id\n      # Šarže / datum minimální trvanlivosti přesně podle zdroje; null = celé zboží.\n      lotText\n      # Vazba na zboží, i když ho čtenář nevidí (product pak null) — „jen řetězec\" je bez něj.\n      hasProduct\n      # Vazba s řetězcem = týká se jen jeho prodejen.\n      chain {\n        id\n        name\n        country\n      }\n      product {\n        id\n        name\n        photos {\n          id\n          thumbnailUrl\n        }\n        externalImage {\n          thumbnailUrl\n          attribution\n        }\n      }\n    }\n  }\n": types.ProductNoticeFieldsFragmentDoc,
    "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Stejné pole jako v ProductSummaryFields — detail se místy předává jako souhrn (výsledek\n    # lookupByCode v nabídce párování), a ten ikonku upozornění nese vždy.\n    noticeBadge {\n      sentiment\n      severity\n    }\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n": types.ProductFieldsFragmentDoc,
    "\n  fragment PriceAnnouncementFields on PriceAnnouncement {\n    id\n    chain {\n      id\n      name\n      country\n    }\n    priceAmount\n    currency\n    priceKind\n    quantityBasis\n    multibuyQty\n    multibuyTotal\n    regularPrice\n    unitPrice\n    converted {\n      ...ConvertedPriceFields\n    }\n    validFrom\n    validTo\n  }\n": types.PriceAnnouncementFieldsFragmentDoc,
    "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n    # Aktivní upozornění (stažení z prodeje, nález úřadu, test, ocenění) — pořadí určuje server:\n    # HIGH, negativní, nejnovější. Karty nad cenami na detailu, výrazné upozornění u skenu EANu.\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n": types.ProductDetailFieldsFragmentDoc,
    "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n    # Ikonka u miniatury (shared/notice-badge.ts) — nejzávažnější aktivní upozornění, null = žádné.\n    # Jen sentiment a závažnost; text upozornění se tahá až tam, kde se čte (detail, sken EANu).\n    noticeBadge {\n      sentiment\n      severity\n    }\n  }\n": types.ProductSummaryFieldsFragmentDoc,
    "\n  fragment PublicationStatusFields on PublicationStatus {\n    state\n    confirmationsReceived\n    confirmationsRequired\n    verified\n  }\n": types.PublicationStatusFieldsFragmentDoc,
    "\n  fragment ProductReviewFields on ProductReview {\n    id\n    stars\n    text\n    authorPublicUid\n    authorName\n    createdAt\n    updatedAt\n    mine\n  }\n": types.ProductReviewFieldsFragmentDoc,
    "\n  fragment SearchItemFields on ProductSearchItem {\n    product {\n      ...ProductSummaryFields\n    }\n    observationCount\n    bestPrice\n    bestUnitPrice\n    currency\n    bestPriceObservations\n    lastObservedAt\n    qualityAverage\n    qualityCount\n    converted {\n      ...ConvertedPriceFields\n    }\n    convertedUnit {\n      ...ConvertedPriceFields\n    }\n    cheapestStore {\n      ...StoreFields\n    }\n  }\n": types.SearchItemFieldsFragmentDoc,
    "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    # Jazyk titulku a textu níž; ostatní jazyky jsou v translations.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    sourceLang\n    sourcePublishedAt\n    country\n    category {\n      id\n      name\n    }\n    # Úřední zdroj smí být zveřejněný i bez vazby; autoPublished = zveřejnil ho agent sám.\n    official\n    autoPublished\n    translations {\n      lang\n      title\n      body\n      machineTranslated\n    }\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      # Jak vazba vznikla (přesný EAN, značka a model, podobný název, moderátor).\n      matchMethod\n      lotText\n      chain {\n        id\n        name\n        chainType\n        country\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n": types.ModerationNoticeFieldsFragmentDoc,
    "\n  fragment LeafletSummaryFields on LeafletSummary {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    title\n    validFrom\n    validTo\n    status\n    pageCount\n    itemCount\n    pendingCount\n    approvedCount\n    sourceName\n    originalName\n    createdAt\n    lastError\n  }\n": types.LeafletSummaryFieldsFragmentDoc,
    "\n  fragment LeafletItemFields on LeafletItem {\n    id\n    pageNo\n    seq\n    bbox {\n      x\n      y\n      w\n      h\n    }\n    rawText\n    name\n    brand\n    netContentValue\n    netContentUom\n    variableWeight\n    quantityBasis\n    priceAmount\n    regularPrice\n    priceKind\n    multibuyQty\n    multibuyTotal\n    validFrom\n    validTo\n    confidence\n    candidates {\n      score\n      product {\n        ...ProductSummaryFields\n        netContentUom\n      }\n    }\n    product {\n      ...ProductSummaryFields\n      netContentUom\n    }\n    createProduct\n    category {\n      id\n      name\n    }\n    status\n    announcementId\n  }\n": types.LeafletItemFieldsFragmentDoc,
    "\n  fragment LeafletDetailFields on LeafletDetail {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    country\n    title\n    validFrom\n    validTo\n    status\n    currency\n    pages {\n      pageNo\n      width\n      height\n      url\n    }\n    items {\n      ...LeafletItemFields\n    }\n    sourceName\n    originalName\n    originalUrl\n    createdAt\n    processedAt\n    rejectReason\n    lastError\n    attempts\n  }\n": types.LeafletDetailFieldsFragmentDoc,
    "\n      query ModerationLeaflets($status: LeafletStatus, $first: Int, $offset: Int) {\n        moderationLeaflets(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...LeafletSummaryFields\n          }\n        }\n      }\n    ": types.ModerationLeafletsDocument,
    "\n      query ModerationLeaflet($id: ID!) {\n        moderationLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": types.ModerationLeafletDocument,
    "\n        query LeafletSettings {\n          leafletSettings {\n            bulkApproveMinConfidence\n            maxFileMb\n          }\n        }\n      ": types.LeafletSettingsDocument,
    "\n      mutation UpdateLeafletHeader($id: ID!, $input: LeafletHeaderInput!) {\n        updateLeafletHeader(id: $id, input: $input) {\n          ...LeafletDetailFields\n        }\n      }\n    ": types.UpdateLeafletHeaderDocument,
    "\n      mutation UpdateLeafletItem($id: ID!, $input: LeafletItemInput!) {\n        updateLeafletItem(id: $id, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    ": types.UpdateLeafletItemDocument,
    "\n      mutation AddLeafletItem($leafletId: ID!, $input: LeafletItemInput!) {\n        addLeafletItem(leafletId: $leafletId, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    ": types.AddLeafletItemDocument,
    "\n      mutation SetLeafletItemsStatus($ids: [ID!]!, $status: LeafletItemStatus!) {\n        setLeafletItemsStatus(ids: $ids, status: $status) {\n          ...LeafletItemFields\n        }\n      }\n    ": types.SetLeafletItemsStatusDocument,
    "\n      mutation ApproveLeaflet($id: ID!) {\n        approveLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": types.ApproveLeafletDocument,
    "\n      mutation RejectLeaflet($id: ID!, $reason: String!) {\n        rejectLeaflet(id: $id, reason: $reason) {\n          ...LeafletDetailFields\n        }\n      }\n    ": types.RejectLeafletDocument,
    "\n      mutation RequeueLeaflet($id: ID!) {\n        requeueLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    ": types.RequeueLeafletDocument,
    "\n      mutation WithdrawPriceAnnouncement($id: ID!, $reason: String!) {\n        withdrawPriceAnnouncement(id: $id, reason: $reason)\n      }\n    ": types.WithdrawPriceAnnouncementDocument,
    "\n      query LeafletProductSuggestions($name: String, $first: Int) {\n        productSuggestions(name: $name, first: $first) {\n          ...ProductSummaryFields\n          netContentUom\n        }\n      }\n    ": types.LeafletProductSuggestionsDocument,
    "\n  fragment LeafletSourceFields on LeafletSource {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    name\n    fetchKind\n    url\n    linkPattern\n    allowedHosts\n    enabled\n    checkIntervalHours\n    lastCheckedAt\n    lastError\n    termsNote\n  }\n": types.LeafletSourceFieldsFragmentDoc,
    "\n      query LeafletSources {\n        leafletSources {\n          ...LeafletSourceFields\n        }\n      }\n    ": types.LeafletSourcesDocument,
    "\n      mutation CreateLeafletSource($input: LeafletSourceInput!) {\n        createLeafletSource(input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    ": types.CreateLeafletSourceDocument,
    "\n      mutation UpdateLeafletSource($id: ID!, $input: LeafletSourceInput!) {\n        updateLeafletSource(id: $id, input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    ": types.UpdateLeafletSourceDocument,
    "\n      mutation DeleteLeafletSource($id: ID!) {\n        deleteLeafletSource(id: $id)\n      }\n    ": types.DeleteLeafletSourceDocument,
    "\n      mutation CheckLeafletSourceNow($id: ID!) {\n        checkLeafletSourceNow(id: $id) {\n          ...LeafletSourceFields\n        }\n      }\n    ": types.CheckLeafletSourceNowDocument,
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
    "\n      query ModerationNotices(\n        $status: NoticeStatus\n        $first: Int\n        $offset: Int\n        $withSuggestedLinks: Boolean\n      ) {\n        moderationNotices(\n          status: $status\n          first: $first\n          offset: $offset\n          withSuggestedLinks: $withSuggestedLinks\n        ) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    ": types.ModerationNoticesDocument,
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
    "\n      query ProductNotices(\n        $kind: NoticeKind\n        $sentiment: NoticeSentiment\n        $countries: [String!]\n        $categories: [String!]\n        $first: Int\n        $offset: Int\n      ) {\n        productNotices(\n          kind: $kind\n          sentiment: $sentiment\n          countries: $countries\n          categories: $categories\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    ": types.ProductNoticesDocument,
    "\n      query MyNoticeMatches($categories: [String!]) {\n        myNoticeMatches(categories: $categories) {\n          matchedAt\n          notice {\n            ...ProductNoticeFields\n          }\n          product {\n            id\n            name\n            photos {\n              id\n              thumbnailUrl\n            }\n            externalImage {\n              thumbnailUrl\n              attribution\n            }\n          }\n        }\n      }\n    ": types.MyNoticeMatchesDocument,
    "\n      query NewNoticeMatches($since: DateTime, $categories: [String!]) {\n        myNoticeMatches(since: $since, categories: $categories) {\n          matchedAt\n          notice {\n            id\n          }\n        }\n      }\n    ": types.NewNoticeMatchesDocument,
    "\n      query NoticesForProduct($id: ID!) {\n        product(id: $id) {\n          id\n          name\n          notices {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    ": types.NoticesForProductDocument,
    "\n      query SearchProducts(\n        $query: String!\n        $storeId: ID\n        $city: String\n        $categoryId: ID\n        $country: String\n        $sort: ProductSort\n        $first: Int\n        $offset: Int\n      ) {\n        searchProducts(\n          query: $query\n          storeId: $storeId\n          city: $city\n          categoryId: $categoryId\n          country: $country\n          sort: $sort\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...SearchItemFields\n          }\n        }\n      }\n    ": types.SearchProductsDocument,
    "\n      query SearchFacets($country: String) {\n        searchFacets(country: $country) {\n          cities\n          stores {\n            ...StoreFields\n          }\n        }\n      }\n    ": types.SearchFacetsDocument,
    "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n          announcements {\n            ...PriceAnnouncementFields\n          }\n        }\n      }\n    ": types.ProductDocument,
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
    "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n    # Upozornění, která se týkají TOHOTO nákupu — server je filtruje podle data nákupu\n    # a řetězce účtenky (docs/upozorneni.md, „Vazby\"), klient nic nefiltruje. Ikonka řádku\n    # se proto bere odsud, ne z product.noticeBadge (ten neví nic o tomhle nákupu).\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n": types.ReceiptLineFieldsFragmentDoc,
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
    "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n          country\n          aliases\n        }\n      }\n    ": types.ChainsDocument,
    "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    ": types.CompanyByIcoDocument,
    "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          admin\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.MeDocument,
    "\n      mutation SetLocale($locale: String!, $country: String, $initialCountry: String) {\n        setLocale(locale: $locale, country: $country, initialCountry: $initialCountry) {\n          country\n        }\n      }\n    ": types.SetLocaleDocument,
    "\n      mutation UpdateProfile($input: UpdateProfileInput!) {\n        updateProfile(input: $input) {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.UpdateProfileDocument,
    "\n      mutation DeleteAvatar {\n        deleteAvatar {\n          publicHandle\n          displayName\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    ": types.DeleteAvatarDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment AdminChainFields on AdminRetailChain {\n    id\n    externalId\n    name\n    country\n    category\n    format\n    owner\n    status\n    storeCount\n    storeCountQualifier\n    storeCountAsOf\n    aliases\n    note\n    verified\n    sourceUrl\n    hidden\n    lockedFields\n    version\n  }\n"): typeof import('./graphql').AdminChainFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query AdminChains(\n        $query: String\n        $country: String\n        $status: ChainStatus\n        $hidden: Boolean\n        $first: Int\n        $offset: Int\n      ) {\n        adminChains(\n          query: $query\n          country: $country\n          status: $status\n          hidden: $hidden\n          first: $first\n          offset: $offset\n        ) {\n          total\n          items {\n            ...AdminChainFields\n          }\n        }\n      }\n    "): typeof import('./graphql').AdminChainsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateChain($country: String!, $input: RetailChainInput!) {\n        createChain(country: $country, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    "): typeof import('./graphql').CreateChainDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateChain($id: ID!, $version: Int!, $input: RetailChainInput!) {\n        updateChain(id: $id, version: $version, input: $input) {\n          ...AdminChainFields\n        }\n      }\n    "): typeof import('./graphql').UpdateChainDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetChainHidden($id: ID!, $hidden: Boolean!) {\n        setChainHidden(id: $id, hidden: $hidden) {\n          ...AdminChainFields\n        }\n      }\n    "): typeof import('./graphql').SetChainHiddenDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment AdminFeedbackThreadFields on AdminFeedbackThread {\n    id\n    type\n    subject\n    status\n    authorPseudonym\n    createdAt\n    lastActivityAt\n    closedAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n      internal\n      hidden\n    }\n    authorBlock {\n      reason\n      until\n      createdAt\n    }\n  }\n"): typeof import('./graphql').AdminFeedbackThreadFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query AdminFeedbackThreads(\n        $type: FeedbackThreadType\n        $status: FeedbackThreadStatus\n        $first: Int\n        $offset: Int\n      ) {\n        adminFeedbackThreads(type: $type, status: $status, first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            authorPseudonym\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadTotal\n        }\n      }\n    "): typeof import('./graphql').AdminFeedbackThreadsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query AdminFeedbackUnreadCount {\n        adminFeedbackUnreadCount\n      }\n    "): typeof import('./graphql').AdminFeedbackUnreadCountDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query AdminFeedbackThread($id: ID!) {\n        adminFeedbackThread(id: $id) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').AdminFeedbackThreadDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FeedbackRatings($first: Int, $offset: Int) {\n        feedbackRatings(first: $first, offset: $offset) {\n          items {\n            id\n            value\n            comment\n            clientKind\n            appVersion\n            createdAt\n          }\n          totalCount\n          hasMore\n          upCount\n          downCount\n        }\n      }\n    "): typeof import('./graphql').FeedbackRatingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation AdminReplyFeedback($id: ID!, $body: String!) {\n        adminReplyFeedback(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').AdminReplyFeedbackDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation AdminAddFeedbackNote($id: ID!, $body: String!) {\n        adminAddFeedbackNote(id: $id, body: $body) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').AdminAddFeedbackNoteDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetFeedbackThreadStatus($id: ID!, $status: FeedbackThreadStatus!) {\n        setFeedbackThreadStatus(id: $id, status: $status) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').SetFeedbackThreadStatusDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetFeedbackMessageHidden($id: ID!, $hidden: Boolean!) {\n        setFeedbackMessageHidden(id: $id, hidden: $hidden) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').SetFeedbackMessageHiddenDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation BlockFeedbackUser($threadId: ID!, $reason: String!, $until: DateTime) {\n        blockFeedbackUser(threadId: $threadId, reason: $reason, until: $until) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').BlockFeedbackUserDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UnblockFeedbackUser($threadId: ID!) {\n        unblockFeedbackUser(threadId: $threadId) {\n          ...AdminFeedbackThreadFields\n        }\n      }\n    "): typeof import('./graphql').UnblockFeedbackUserDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query AdminFeedbackBlocks {\n        adminFeedbackBlocks {\n          id\n          authorPseudonym\n          reason\n          until\n          createdAt\n        }\n      }\n    "): typeof import('./graphql').AdminFeedbackBlocksDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RemoveFeedbackBlock($id: ID!) {\n        removeFeedbackBlock(id: $id)\n      }\n    "): typeof import('./graphql').RemoveFeedbackBlockDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Countries {\n        countries {\n          code\n          currency\n          defaultLocale\n        }\n      }\n    "): typeof import('./graphql').CountriesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment FeedbackThreadDetailFields on FeedbackThreadDetail {\n    id\n    type\n    subject\n    status\n    createdAt\n    lastActivityAt\n    techInfo {\n      appVersion\n      platform\n      os\n      locale\n    }\n    messages {\n      id\n      authorKind\n      body\n      createdAt\n    }\n    canReply\n  }\n"): typeof import('./graphql').FeedbackThreadDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FeedbackUnreadCount {\n        feedbackUnreadCount\n      }\n    "): typeof import('./graphql').FeedbackUnreadCountDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n        query FeedbackSettings {\n          feedbackSettings {\n            githubIssuesUrl\n            minSubjectLength\n            maxSubjectLength\n            maxBodyLength\n            maxRatingCommentLength\n            promptAfterUses\n            promptAfterDays\n            promptSnoozeDays\n            promptMaxDismissals\n          }\n        }\n      "): typeof import('./graphql').FeedbackSettingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyFeedbackThreads($first: Int, $offset: Int) {\n        myFeedbackThreads(first: $first, offset: $offset) {\n          items {\n            id\n            type\n            subject\n            status\n            createdAt\n            lastActivityAt\n            unreadCount\n          }\n          totalCount\n          hasMore\n          unreadCount\n          canWrite\n        }\n      }\n    "): typeof import('./graphql').MyFeedbackThreadsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyFeedbackThread($id: ID!) {\n        myFeedbackThread(id: $id) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    "): typeof import('./graphql').MyFeedbackThreadDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateFeedbackThread($input: CreateFeedbackThreadInput!) {\n        createFeedbackThread(input: $input) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    "): typeof import('./graphql').CreateFeedbackThreadDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation ReplyFeedbackThread($id: ID!, $body: String!) {\n        replyFeedbackThread(id: $id, body: $body) {\n          ...FeedbackThreadDetailFields\n        }\n      }\n    "): typeof import('./graphql').ReplyFeedbackThreadDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeleteFeedbackThread($id: ID!) {\n        deleteFeedbackThread(id: $id)\n      }\n    "): typeof import('./graphql').DeleteFeedbackThreadDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SubmitFeedbackRating(\n        $value: FeedbackRatingValue!\n        $comment: String\n        $appVersion: String\n      ) {\n        submitFeedbackRating(value: $value, comment: $comment, appVersion: $appVersion)\n      }\n    "): typeof import('./graphql').SubmitFeedbackRatingDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query FxInfo {\n        fxInfo {\n          displayCurrencies\n          latestRateDate\n          attribution\n        }\n      }\n    "): typeof import('./graphql').FxInfoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment StoreFields on Store {\n    id\n    name\n    street\n    city\n    postalCode\n    country\n    lat\n    lon\n    geoSource\n    ico\n    url\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    verified\n    editedByMe\n    pendingConfirmation\n  }\n"): typeof import('./graphql').StoreFieldsFragmentDoc;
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
export function graphql(source: "\n  fragment ProductNoticeFields on ProductNotice {\n    id\n    kind\n    sentiment\n    severity\n    # Jazyk vráceného shrnutí — server vrací překlad do jazyka appky, pokud existuje; jinak\n    # se u textu ukáže, v jakém jazyce je.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    # Jazyk originální stránky zdroje — v jiném jazyce appky karta nabídne překlad prohlížečem.\n    sourceLang\n    # Země zdroje (ISO kód, EU = celoevropský zdroj) a úřední zdroj — úřední nález se\n    # zveřejňuje sám, takže patička karty nesmí tvrdit, že ho zveřejnil moderátor.\n    country\n    official\n    sourcePublishedAt\n    validFrom\n    validUntil\n    publishedAt\n    links {\n      id\n      # Šarže / datum minimální trvanlivosti přesně podle zdroje; null = celé zboží.\n      lotText\n      # Vazba na zboží, i když ho čtenář nevidí (product pak null) — „jen řetězec\" je bez něj.\n      hasProduct\n      # Vazba s řetězcem = týká se jen jeho prodejen.\n      chain {\n        id\n        name\n        country\n      }\n      product {\n        id\n        name\n        photos {\n          id\n          thumbnailUrl\n        }\n        externalImage {\n          thumbnailUrl\n          attribution\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').ProductNoticeFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductFields on Product {\n    id\n    name\n    # Jazyk, ze kterého název skutečně je — 'de' u zboží, které český název ještě nemá.\n    nameLang\n    catalogSource\n    catalogAttribution\n    externalImage {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    unitBase\n    netContentValue\n    netContentUom\n    netContentBase\n    piecesInPack\n    isVariableWeight\n    status\n    isGeneric\n    catalogScope\n    # RECEIPT = „zboží z účtenky\" — bez ověřených náležitostí, kreslí se jinak a jde dopárovat\n    # (shared/receipt-item-tag.ts, product-detail/receipt-item-rematch.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Stejné pole jako v ProductSummaryFields — detail se místy předává jako souhrn (výsledek\n    # lookupByCode v nabídce párování), a ten ikonku upozornění nese vždy.\n    noticeBadge {\n      sentiment\n      severity\n    }\n    prices {\n      ...PriceCurrentFields\n    }\n  }\n"): typeof import('./graphql').ProductFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PriceAnnouncementFields on PriceAnnouncement {\n    id\n    chain {\n      id\n      name\n      country\n    }\n    priceAmount\n    currency\n    priceKind\n    quantityBasis\n    multibuyQty\n    multibuyTotal\n    regularPrice\n    unitPrice\n    converted {\n      ...ConvertedPriceFields\n    }\n    validFrom\n    validTo\n  }\n"): typeof import('./graphql').PriceAnnouncementFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductDetailFields on Product {\n    ...ProductFields\n    gtin\n    names {\n      lang\n      name\n      source\n      editedByMe\n    }\n    # Obal i etiketa ve všech jazycích, které OFF má — etiketa je vyfocený text složení,\n    # takže bez jazyka je k ničemu (docs/lokalizace.md).\n    externalImages {\n      url\n      thumbnailUrl\n      kind\n      lang\n      attribution\n    }\n    stats {\n      observationCount\n      storeCount\n      lastObservedAt\n      bestPrice\n      bestUnitPrice\n      bestPriceCurrency\n      bestPriceConverted {\n        ...ConvertedPriceFields\n      }\n      cheapestStore {\n        ...StoreFields\n      }\n    }\n    quality {\n      average\n      count\n    }\n    myQualityRating\n    reviewCount\n    myReviewText\n    externalLinks {\n      kind\n      label\n      url\n      attribution\n    }\n    myPrices {\n      store {\n        ...StoreFields\n      }\n      priceKind\n      priceAmount\n      unitPrice\n      currency\n      observedAt\n      converted {\n        ...ConvertedPriceFields\n      }\n      promoValidFrom\n      promoValidTo\n    }\n    photos {\n      ...PhotoFields\n    }\n    # Jak zboží tisknou obchody na účtenku (core.product_store_label) — jen aktivní označení,\n    # slouží k párování, ne k hledání. Karta „Názvy na účtenkách\" (product-detail/receipt-labels).\n    storeLabels {\n      label\n      chainName\n      storeName\n      lastSeenAt\n    }\n    # Aktivní upozornění (stažení z prodeje, nález úřadu, test, ocenění) — pořadí určuje server:\n    # HIGH, negativní, nejnovější. Karty nad cenami na detailu, výrazné upozornění u skenu EANu.\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n"): typeof import('./graphql').ProductDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ProductSummaryFields on Product {\n    id\n    name\n    nameLang\n    brand {\n      id\n      name\n      slug\n    }\n    category {\n      id\n      name\n      slug\n      path\n    }\n    # Význam ceny (za kg/l/kus/balení) — dopárování zboží z účtenky nenabídne cíl, kam by\n    # ceny nešly převést (shared/merge-units.ts, server ProductMergeUnits).\n    unitBase\n    netContentValue\n    isVariableWeight\n    isGeneric\n    # Nepotvrzená (DRAFT) položka se v nabídce ukáže, ale označená a až za potvrzenými —\n    # bez tohohle pole ji klient nemá jak odlišit (docs/reputace.md, \"Zboží bez čárového kódu\").\n    status\n    catalogScope\n    # Zboží z účtenky se v nabídce i výsledcích hledání označí (shared/receipt-item-tag.ts).\n    createdVia\n    scopeChain {\n      id\n      name\n      chainType\n    }\n    scopeStore {\n      ...StoreFields\n    }\n    verified\n    editedByMe\n    # Jen thumbnailUrl (ne celý PhotoFields fragment) — tenhle fragment se tahá pro každý řádek\n    # výsledků hledání/zápisu ceny, kde stačí miniatura (shared/product-thumb.ts). Priorita\n    # zdroje: vlastní fotka > OFF > zástupná ikona, stejné pravidlo jako na detailu zboží.\n    photos {\n      id\n      thumbnailUrl\n    }\n    externalImage {\n      thumbnailUrl\n      attribution\n    }\n    # Ikonka u miniatury (shared/notice-badge.ts) — nejzávažnější aktivní upozornění, null = žádné.\n    # Jen sentiment a závažnost; text upozornění se tahá až tam, kde se čte (detail, sken EANu).\n    noticeBadge {\n      sentiment\n      severity\n    }\n  }\n"): typeof import('./graphql').ProductSummaryFieldsFragmentDoc;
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
export function graphql(source: "\n  fragment ModerationNoticeFields on ModerationNotice {\n    id\n    kind\n    sentiment\n    severity\n    status\n    origin\n    # Jazyk titulku a textu níž; ostatní jazyky jsou v translations.\n    lang\n    title\n    body\n    sourceUrl\n    sourceName\n    sourceLang\n    sourcePublishedAt\n    country\n    category {\n      id\n      name\n    }\n    # Úřední zdroj smí být zveřejněný i bez vazby; autoPublished = zveřejnil ho agent sám.\n    official\n    autoPublished\n    translations {\n      lang\n      title\n      body\n      machineTranslated\n    }\n    validFrom\n    validUntil\n    moderatorNote\n    createdAt\n    updatedAt\n    publishedAt\n    withdrawnAt\n    withdrawReason\n    links {\n      id\n      status\n      confidence\n      reason\n      # Jak vazba vznikla (přesný EAN, značka a model, podobný název, moderátor).\n      matchMethod\n      lotText\n      chain {\n        id\n        name\n        chainType\n        country\n      }\n      product {\n        ...ProductSummaryFields\n        gtin\n        netContentUom\n      }\n    }\n  }\n"): typeof import('./graphql').ModerationNoticeFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment LeafletSummaryFields on LeafletSummary {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    title\n    validFrom\n    validTo\n    status\n    pageCount\n    itemCount\n    pendingCount\n    approvedCount\n    sourceName\n    originalName\n    createdAt\n    lastError\n  }\n"): typeof import('./graphql').LeafletSummaryFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment LeafletItemFields on LeafletItem {\n    id\n    pageNo\n    seq\n    bbox {\n      x\n      y\n      w\n      h\n    }\n    rawText\n    name\n    brand\n    netContentValue\n    netContentUom\n    variableWeight\n    quantityBasis\n    priceAmount\n    regularPrice\n    priceKind\n    multibuyQty\n    multibuyTotal\n    validFrom\n    validTo\n    confidence\n    candidates {\n      score\n      product {\n        ...ProductSummaryFields\n        netContentUom\n      }\n    }\n    product {\n      ...ProductSummaryFields\n      netContentUom\n    }\n    createProduct\n    category {\n      id\n      name\n    }\n    status\n    announcementId\n  }\n"): typeof import('./graphql').LeafletItemFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment LeafletDetailFields on LeafletDetail {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    country\n    title\n    validFrom\n    validTo\n    status\n    currency\n    pages {\n      pageNo\n      width\n      height\n      url\n    }\n    items {\n      ...LeafletItemFields\n    }\n    sourceName\n    originalName\n    originalUrl\n    createdAt\n    processedAt\n    rejectReason\n    lastError\n    attempts\n  }\n"): typeof import('./graphql').LeafletDetailFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ModerationLeaflets($status: LeafletStatus, $first: Int, $offset: Int) {\n        moderationLeaflets(status: $status, first: $first, offset: $offset) {\n          totalCount\n          items {\n            ...LeafletSummaryFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ModerationLeafletsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query ModerationLeaflet($id: ID!) {\n        moderationLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    "): typeof import('./graphql').ModerationLeafletDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n        query LeafletSettings {\n          leafletSettings {\n            bulkApproveMinConfidence\n            maxFileMb\n          }\n        }\n      "): typeof import('./graphql').LeafletSettingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateLeafletHeader($id: ID!, $input: LeafletHeaderInput!) {\n        updateLeafletHeader(id: $id, input: $input) {\n          ...LeafletDetailFields\n        }\n      }\n    "): typeof import('./graphql').UpdateLeafletHeaderDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateLeafletItem($id: ID!, $input: LeafletItemInput!) {\n        updateLeafletItem(id: $id, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    "): typeof import('./graphql').UpdateLeafletItemDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation AddLeafletItem($leafletId: ID!, $input: LeafletItemInput!) {\n        addLeafletItem(leafletId: $leafletId, input: $input) {\n          ...LeafletItemFields\n        }\n      }\n    "): typeof import('./graphql').AddLeafletItemDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetLeafletItemsStatus($ids: [ID!]!, $status: LeafletItemStatus!) {\n        setLeafletItemsStatus(ids: $ids, status: $status) {\n          ...LeafletItemFields\n        }\n      }\n    "): typeof import('./graphql').SetLeafletItemsStatusDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation ApproveLeaflet($id: ID!) {\n        approveLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    "): typeof import('./graphql').ApproveLeafletDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RejectLeaflet($id: ID!, $reason: String!) {\n        rejectLeaflet(id: $id, reason: $reason) {\n          ...LeafletDetailFields\n        }\n      }\n    "): typeof import('./graphql').RejectLeafletDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation RequeueLeaflet($id: ID!) {\n        requeueLeaflet(id: $id) {\n          ...LeafletDetailFields\n        }\n      }\n    "): typeof import('./graphql').RequeueLeafletDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation WithdrawPriceAnnouncement($id: ID!, $reason: String!) {\n        withdrawPriceAnnouncement(id: $id, reason: $reason)\n      }\n    "): typeof import('./graphql').WithdrawPriceAnnouncementDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query LeafletProductSuggestions($name: String, $first: Int) {\n        productSuggestions(name: $name, first: $first) {\n          ...ProductSummaryFields\n          netContentUom\n        }\n      }\n    "): typeof import('./graphql').LeafletProductSuggestionsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment LeafletSourceFields on LeafletSource {\n    id\n    chain {\n      id\n      name\n      chainType\n      country\n    }\n    name\n    fetchKind\n    url\n    linkPattern\n    allowedHosts\n    enabled\n    checkIntervalHours\n    lastCheckedAt\n    lastError\n    termsNote\n  }\n"): typeof import('./graphql').LeafletSourceFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query LeafletSources {\n        leafletSources {\n          ...LeafletSourceFields\n        }\n      }\n    "): typeof import('./graphql').LeafletSourcesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CreateLeafletSource($input: LeafletSourceInput!) {\n        createLeafletSource(input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    "): typeof import('./graphql').CreateLeafletSourceDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation UpdateLeafletSource($id: ID!, $input: LeafletSourceInput!) {\n        updateLeafletSource(id: $id, input: $input) {\n          ...LeafletSourceFields\n        }\n      }\n    "): typeof import('./graphql').UpdateLeafletSourceDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation DeleteLeafletSource($id: ID!) {\n        deleteLeafletSource(id: $id)\n      }\n    "): typeof import('./graphql').DeleteLeafletSourceDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation CheckLeafletSourceNow($id: ID!) {\n        checkLeafletSourceNow(id: $id) {\n          ...LeafletSourceFields\n        }\n      }\n    "): typeof import('./graphql').CheckLeafletSourceNowDocument;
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
export function graphql(source: "\n      query ModerationNotices(\n        $status: NoticeStatus\n        $first: Int\n        $offset: Int\n        $withSuggestedLinks: Boolean\n      ) {\n        moderationNotices(\n          status: $status\n          first: $first\n          offset: $offset\n          withSuggestedLinks: $withSuggestedLinks\n        ) {\n          totalCount\n          items {\n            ...ModerationNoticeFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ModerationNoticesDocument;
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
export function graphql(source: "\n      query ProductNotices(\n        $kind: NoticeKind\n        $sentiment: NoticeSentiment\n        $countries: [String!]\n        $categories: [String!]\n        $first: Int\n        $offset: Int\n      ) {\n        productNotices(\n          kind: $kind\n          sentiment: $sentiment\n          countries: $countries\n          categories: $categories\n          first: $first\n          offset: $offset\n        ) {\n          totalCount\n          hasMore\n          items {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ProductNoticesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query MyNoticeMatches($categories: [String!]) {\n        myNoticeMatches(categories: $categories) {\n          matchedAt\n          notice {\n            ...ProductNoticeFields\n          }\n          product {\n            id\n            name\n            photos {\n              id\n              thumbnailUrl\n            }\n            externalImage {\n              thumbnailUrl\n              attribution\n            }\n          }\n        }\n      }\n    "): typeof import('./graphql').MyNoticeMatchesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query NewNoticeMatches($since: DateTime, $categories: [String!]) {\n        myNoticeMatches(since: $since, categories: $categories) {\n          matchedAt\n          notice {\n            id\n          }\n        }\n      }\n    "): typeof import('./graphql').NewNoticeMatchesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query NoticesForProduct($id: ID!) {\n        product(id: $id) {\n          id\n          name\n          notices {\n            ...ProductNoticeFields\n          }\n        }\n      }\n    "): typeof import('./graphql').NoticesForProductDocument;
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
export function graphql(source: "\n      query Product($id: ID!) {\n        product(id: $id) {\n          ...ProductDetailFields\n          announcements {\n            ...PriceAnnouncementFields\n          }\n        }\n      }\n    "): typeof import('./graphql').ProductDocument;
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
export function graphql(source: "\n  fragment ReceiptLineFields on ReceiptLine {\n    id\n    lineNo\n    labelRaw\n    labelDisplay\n    internalCode\n    quantity\n    quantityUnit\n    unitPrice\n    lineTotal\n    discountAmount\n    priceKind\n    # Druh ceny po slevě, kterou potvrzení zapíše — podle zaškrtnutí karty u účtenky.\n    discountPriceKind\n    status\n    matchSource\n    product {\n      ...ProductSummaryFields\n    }\n    observationId\n    confirmed\n    skipReason\n    # Záloha a vratný obal — předem se nezaškrtnou a jako zboží z účtenky se nezveřejní.\n    nonProduct\n    # Vypadá na chybu čtení — při nesouhlasícím součtu se řádek zvýrazní ke kontrole.\n    suspicious\n    offCandidate {\n      code\n      name\n      nameLang\n      brandName\n      netContentValue\n      netContentUom\n      image {\n        url\n        thumbnailUrl\n        kind\n        lang\n        attribution\n      }\n      sourceUrl\n      attribution\n    }\n    # Upozornění, která se týkají TOHOTO nákupu — server je filtruje podle data nákupu\n    # a řetězce účtenky (docs/upozorneni.md, „Vazby\"), klient nic nefiltruje. Ikonka řádku\n    # se proto bere odsud, ne z product.noticeBadge (ten neví nic o tomhle nákupu).\n    notices {\n      ...ProductNoticeFields\n    }\n  }\n"): typeof import('./graphql').ReceiptLineFieldsFragmentDoc;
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
export function graphql(source: "\n      query Chains($query: String, $country: String, $first: Int) {\n        chains(query: $query, country: $country, first: $first) {\n          id\n          name\n          chainType\n          country\n          aliases\n        }\n      }\n    "): typeof import('./graphql').ChainsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query CompanyByIco($ico: String!) {\n        companyByIco(ico: $ico) {\n          ico\n          name\n          street\n          city\n          postalCode\n        }\n      }\n    "): typeof import('./graphql').CompanyByIcoDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      query Me {\n        me {\n          publicHandle\n          displayName\n          createdAt\n          trusted\n          moderator\n          admin\n          locale\n          country\n          profile {\n            ...ProfileFields\n          }\n        }\n      }\n    "): typeof import('./graphql').MeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n      mutation SetLocale($locale: String!, $country: String, $initialCountry: String) {\n        setLocale(locale: $locale, country: $country, initialCountry: $initialCountry) {\n          country\n        }\n      }\n    "): typeof import('./graphql').SetLocaleDocument;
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
