package cz.kvalitacena

import android.content.Context
import cz.kvalitacena.auth.AuthRepository
import cz.kvalitacena.feedback.FeedbackPrefs
import cz.kvalitacena.feedback.FeedbackUnreadCounter
import cz.kvalitacena.network.AcceptLanguageInterceptor
import cz.kvalitacena.network.ClientKindInterceptor
import cz.kvalitacena.network.ClientVersionInterceptor
import cz.kvalitacena.network.DisplayCurrencyInterceptor
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.network.MediaClient
import cz.kvalitacena.network.NetworkMonitor
import cz.kvalitacena.notice.NoticePrefs
import cz.kvalitacena.price.PendingPriceStore
import cz.kvalitacena.price.StoreCache
import cz.kvalitacena.receipt.PendingReceiptStore
import cz.kvalitacena.receipt.ReceiptDraftStore
import cz.kvalitacena.receipt.ReceiptPrefs
import cz.kvalitacena.ui.common.NetworkCountry
import cz.kvalitacena.ui.settings.AutoOpenMapStore
import cz.kvalitacena.ui.settings.CountryStore
import cz.kvalitacena.ui.settings.CountrySync
import cz.kvalitacena.ui.settings.currentLangTag
import cz.kvalitacena.ui.settings.DisplayCurrencyStore
import cz.kvalitacena.ui.settings.LastStoreStore
import cz.kvalitacena.ui.settings.NearbyRadiusStore
import cz.kvalitacena.ui.settings.NoticeFilterStore
import cz.kvalitacena.ui.settings.PriceEntryVisibilityStore
import cz.kvalitacena.ui.settings.SearchFilterStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

/** Ruční DI bez Hiltu/Daggeru — appka je malá, jeden container stačí. */
object AppContainer {
  lateinit var httpClient: OkHttpClient
    private set

  lateinit var authRepository: AuthRepository
    private set

  lateinit var graphQlClient: GraphQlClient
    private set

  lateinit var mediaClient: MediaClient
    private set

  lateinit var displayCurrencyStore: DisplayCurrencyStore
    private set

  lateinit var countryStore: CountryStore
    private set

  /** Země mobilní sítě — jen nápověda pro výchozí volby, neopouští telefon. */
  lateinit var networkCountry: NetworkCountry
    private set

  /** Srovnání země v zařízení se zemí účtu — volá MainActivity a Nastavení. */
  lateinit var countrySync: CountrySync
    private set

  lateinit var priceEntryVisibilityStore: PriceEntryVisibilityStore
    private set

  lateinit var searchFilterStore: SearchFilterStore
    private set

  lateinit var lastStoreStore: LastStoreStore
    private set

  lateinit var nearbyRadiusStore: NearbyRadiusStore
    private set

  lateinit var autoOpenMapStore: AutoOpenMapStore
    private set

  lateinit var networkMonitor: NetworkMonitor
    private set

  /** Upozornění ke zboží — nastavení seznamu (země zdroje, kategorie) a stav denní kontroly. */
  lateinit var noticeFilterStore: NoticeFilterStore
    private set

  lateinit var noticePrefs: NoticePrefs
    private set

  /** Účtenky (docs/soukromi.md, „Účtenky") — souhlas, koncept mezi focením a odesláním, fronta. */
  lateinit var receiptPrefs: ReceiptPrefs
    private set

  lateinit var receiptDraft: ReceiptDraftStore
    private set

  lateinit var pendingReceipts: PendingReceiptStore
    private set

  /** Ceny zapsané bez signálu, čekající na odeslání, a obchody známé zařízení pro výběr offline. */
  lateinit var pendingPrices: PendingPriceStore
    private set

  lateinit var storeCache: StoreCache
    private set

  /** Zpětná vazba — lokální stav nenápadné výzvy a odznak nepřečtených odpovědí správce. */
  lateinit var feedbackPrefs: FeedbackPrefs
    private set

  lateinit var feedbackUnread: FeedbackUnreadCounter
    private set

  @Synchronized
  fun init(context: Context) {
    if (::authRepository.isInitialized) return
    displayCurrencyStore = DisplayCurrencyStore(context.applicationContext)
    countryStore = CountryStore(context.applicationContext)
    networkCountry = NetworkCountry(context.applicationContext)
    priceEntryVisibilityStore = PriceEntryVisibilityStore(context.applicationContext)
    searchFilterStore = SearchFilterStore(context.applicationContext)
    lastStoreStore = LastStoreStore(context.applicationContext)
    nearbyRadiusStore = NearbyRadiusStore(context.applicationContext)
    autoOpenMapStore = AutoOpenMapStore(context.applicationContext)
    networkMonitor = NetworkMonitor(context.applicationContext)
    noticeFilterStore = NoticeFilterStore(context.applicationContext)
    noticePrefs = NoticePrefs(context.applicationContext)
    receiptPrefs = ReceiptPrefs(context.applicationContext)
    receiptDraft = ReceiptDraftStore(context.applicationContext.filesDir)
    pendingReceipts = PendingReceiptStore(context.applicationContext.filesDir)
    pendingPrices = PendingPriceStore(context.applicationContext.filesDir)
    storeCache = StoreCache(context.applicationContext.filesDir)
    feedbackPrefs = FeedbackPrefs(context.applicationContext)
    // Jeden sdílený klient pro GraphQL/REST/Coil místo tří samostatných OkHttpClient()
    // instancí — sdílí connection pool a všude jde stejný Accept-Language i X-Display-Currency
    // (docs/lokalizace.md).
    httpClient = OkHttpClient.Builder()
      .addInterceptor(AcceptLanguageInterceptor())
      .addInterceptor(DisplayCurrencyInterceptor(displayCurrencyStore))
      .addInterceptor(ClientVersionInterceptor())
      .addInterceptor(ClientKindInterceptor())
      // Explicitně, ne spoléhat na OkHttp výchozích 10 s — stejná pojistka jako SMTP timeouty
      // na backendu (application-prod.yml), ať appka na pomalé/nedostupné síti nevisí neurčito.
      .connectTimeout(5, TimeUnit.SECONDS)
      .readTimeout(10, TimeUnit.SECONDS)
      .writeTimeout(10, TimeUnit.SECONDS)
      .build()
    authRepository = AuthRepository(context.applicationContext, httpClient)
    graphQlClient = GraphQlClient(authRepository, httpClient, country = { countryStore.country })
    mediaClient = MediaClient(authRepository, httpClient)
    feedbackUnread = FeedbackUnreadCounter(graphQlClient, authRepository)
    countrySync = CountrySync(
      scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
      isLoggedIn = { authRepository.isLoggedIn.value },
      localCountry = { countryStore.country },
      applyCountry = { countryStore.select(it) },
      isPending = { countryStore.pending },
      setPending = { countryStore.pending = it },
      loadCountry = { graphQlClient.me()?.let { CountrySync.AccountCountry(it.country) } },
      saveCountry = { graphQlClient.setLocale(currentLangTag(), it) },
      initializeCountry = { graphQlClient.initializeCountry(currentLangTag(), it).country },
    )
  }
}
