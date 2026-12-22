package cz.kvalitacena.ui.notices

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.R
import cz.kvalitacena.auth.AuthRepository
import cz.kvalitacena.network.Category
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.notice.NoticePrefs
import cz.kvalitacena.notice.OwnNoticeGroup
import cz.kvalitacena.notice.groupOwnMatches
import cz.kvalitacena.notice.newOwnNoticeIds
import cz.kvalitacena.ui.common.KNOWN_COUNTRIES
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.sentimentOfKind
import cz.kvalitacena.ui.common.toUiText
import cz.kvalitacena.ui.settings.CountryStore
import cz.kvalitacena.ui.settings.NoticeFilterStore
import java.time.Instant
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val PAGE_SIZE = 20

/**
 * Seznam aktivních upozornění ke zboží (`productNotices`, docs/upozorneni.md) s filtrem druhu
 * a sentimentu, nastavením „Země zdroje" a „Kategorie" ([NoticeFilterStore], jen v telefonu)
 * a stránkováním. Veřejný dotaz — anonym vidí totéž co přihlášený, takže tu nehrozí past
 * prošlého tokenu (anonymní odpověď = správná odpověď).
 *
 * Nad ním pro přihlášeného sekce „Týká se tvého zboží" (`myNoticeMatches`) — tam past prošlého
 * tokenu hrozí: server by prošlý token tiše odbavil jako anonyma a vrátil prázdný seznam, takže
 * se platný token ověří předem ([loadOwn]).
 *
 * Bez offline cache, stejně jako detail zboží: upozornění se mění (stažení moderátorem ho má
 * okamžitě skrýt, docs/upozorneni.md, „Zásady"), takže stará kopie z telefonu by mohla ukazovat
 * stažené upozornění. Bez signálu obrazovka řekne, že se seznam načte po připojení, a jakmile
 * se signál vrátí, načte ho sama (NoticeListScreen).
 */
class NoticeListViewModel(
  private val graphQlClient: GraphQlClient,
  private val filterStore: NoticeFilterStore,
  private val countryStore: CountryStore,
  private val auth: AuthRepository,
  private val noticePrefs: NoticePrefs,
) : ViewModel() {

  var items by mutableStateOf<List<ProductNotice>>(emptyList())
    private set
  var totalCount by mutableIntStateOf(0)
    private set
  var hasMore by mutableStateOf(false)
    private set
  var loading by mutableStateOf(true)
    private set
  var loadingMore by mutableStateOf(false)
    private set

  /** Aspoň jedna odpověď dorazila — pak se chyba ukazuje v seznamu a filtry nezmizí. */
  var loadedOnce by mutableStateOf(false)
    private set
  var error by mutableStateOf<UiText?>(null)
    private set

  /** Donačtení další stránky selhalo — dosavadní položky zůstávají, pod nimi jde zkusit znovu. */
  var loadMoreError by mutableStateOf<UiText?>(null)
    private set

  /** `enum NoticeSentiment`, null = vše. */
  var sentiment by mutableStateOf<String?>(null)
    private set

  /** `enum NoticeKind`, null = všechny druhy (zvoleného sentimentu). */
  var kind by mutableStateOf<String?>(null)
    private set

  /** Filtr druhu/sentimentu — jde zrušit jedním „Zrušit filtr". */
  val hasFilter: Boolean get() = sentiment != null || kind != null

  // --- Nastavení „Země zdroje" a „Kategorie"

  /** Země appky z Nastavení — výchozí výběr zemí zdroje se řídí jí. */
  val appCountry: String get() = countryStore.country

  /** Země zdroje, které jdou na server; prázdné = všechny. */
  val countries: List<String> get() = effectiveNoticeCountries(filterStore.countriesOverride, appCountry)

  /** Slugy kořenových kategorií (+ `OTHER`), které jdou na server; prázdné = všechny. */
  val categories: List<String> get() = filterStore.categories.sorted()

  /** Nastavení zúžilo seznam — prázdný výsledek pak nabídne výběr upravit, ne „žádná upozornění". */
  val hasSourceFilter: Boolean get() = countries.isNotEmpty() || categories.isNotEmpty()

  /** Země k nabídce (číselník appky `Query.countries`, dokud nedorazí, statický seznam). */
  var knownCountries by mutableStateOf<List<String>>(KNOWN_COUNTRIES.toList())
    private set

  /** Kořenové kategorie k nabídce a k popisku výběru. */
  var rootCategories by mutableStateOf<List<Category>>(emptyList())
    private set
  var categoriesLoading by mutableStateOf(false)
    private set
  var categoriesError by mutableStateOf<UiText?>(null)
    private set

  // --- „Týká se tvého zboží"

  var ownGroups by mutableStateOf<List<OwnNoticeGroup>>(emptyList())
    private set
  var ownLoading by mutableStateOf(false)
    private set

  /** Sekce aspoň jednou načtená — do té doby se místo prázdného stavu točí kolečko. */
  var ownLoaded by mutableStateOf(false)
    private set
  var ownError by mutableStateOf<UiText?>(null)
    private set

  /** Upozornění zveřejněná od posledního zobrazení sekce (štítek „Nové"). */
  var ownNewIds by mutableStateOf<Set<String>>(emptySet())
    private set

  /**
   * Kdy uživatel sekci viděl naposledy PŘED otevřením téhle obrazovky — čte se jednou, ať štítek
   * „Nové" nezmizí po změně filtru kategorií (každé načtení čas zobrazení posune).
   */
  private var seenBefore: Instant? = null
  private var seenBeforeRead = false

  /**
   * Pořadí načtení: odpověď, která mezitím zastarala (rychlé přepnutí filtru), se zahodí, ať do
   * seznamu jednoho filtru nedorazí položky jiného — stejný vzor jako ReceiptListViewModel.
   */
  private var generation = 0
  private var loadJob: Job? = null
  private var loadMoreJob: Job? = null
  private var ownGeneration = 0
  private var ownJob: Job? = null

  init {
    refresh()
    loadOptions()
    // Výchozí země zdroje se řídí zemí appky, a ta se může změnit i za běhu (CountrySync).
    viewModelScope.launch {
      snapshotFlow { countries }.drop(1).collect { reloadFromStart() }
    }
  }

  fun refresh() {
    loading = true
    error = null
    loadMoreError = null
    val requestGeneration = ++generation
    loadJob?.cancel()
    loadMoreJob?.cancel()
    loadingMore = false
    val requestedKind = kind
    val requestedSentiment = sentiment
    val requestedCountries = countries
    val requestedCategories = categories
    loadJob = viewModelScope.launch {
      try {
        val page = graphQlClient.productNotices(
          requestedKind,
          requestedSentiment,
          requestedCountries,
          requestedCategories,
          first = PAGE_SIZE,
          offset = 0,
        )
        if (requestGeneration != generation) return@launch
        items = page.items
        totalCount = page.totalCount
        hasMore = page.hasMore
        loadedOnce = true
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        if (requestGeneration == generation) error = e.toUiText()
      } finally {
        if (requestGeneration == generation) loading = false
      }
    }
  }

  /** Volba sentimentu; druh, který k němu nepatří, se zruší (filtr by vrátil vždy prázdno). */
  fun selectSentiment(value: String?) {
    if (value == sentiment) return
    sentiment = value
    kind?.let { if (value != null && sentimentOfKind(it) != value) kind = null }
    reloadFromStart()
  }

  /** Klepnutí na zvolený druh ho zase zruší. */
  fun toggleKind(value: String) {
    kind = if (kind == value) null else value
    reloadFromStart()
  }

  fun clearFilters() {
    if (!hasFilter) return
    sentiment = null
    kind = null
    reloadFromStart()
  }

  /**
   * Uloží výběr zemí a kategorií z panelu nastavení. [selectedCountries] prázdné = všechny
   * země; shoda s výchozím se uloží jako „nezměněno", ať výběr dál sleduje zemi appky. Kategorie
   * mění i sekci „Týká se tvého zboží" (země ne — nález z jiné země se týká stejného EAN).
   */
  fun applySourceFilter(selectedCountries: Set<String>, selectedCategories: Set<String>) {
    val oldCountries = countries
    val oldCategories = categories
    filterStore.selectCountries(countriesOverrideFor(selectedCountries, appCountry))
    filterStore.selectCategories(selectedCategories)
    // Změnu zemí zachytí sledování v init.
    if (countries == oldCountries && categories != oldCategories) reloadFromStart()
    if (categories != oldCategories && (ownLoaded || ownError != null)) loadOwn()
  }

  /** Seznam jiného filtru se načte od začátku — staré položky nesmí probleskout. */
  private fun reloadFromStart() {
    items = emptyList()
    hasMore = false
    totalCount = 0
    refresh()
  }

  fun loadMore() {
    if (loading || loadingMore || !hasMore || loadMoreError != null) return
    loadingMore = true
    val requestGeneration = generation
    val offset = items.size
    val requestedKind = kind
    val requestedSentiment = sentiment
    val requestedCountries = countries
    val requestedCategories = categories
    loadMoreJob = viewModelScope.launch {
      try {
        val page = graphQlClient.productNotices(
          requestedKind,
          requestedSentiment,
          requestedCountries,
          requestedCategories,
          first = PAGE_SIZE,
          offset = offset,
        )
        if (requestGeneration != generation) return@launch
        // Mezi stránkami mohlo přibýt nové upozornění a posunout offset — duplicitu nepřidat.
        items = items + page.items.filter { new -> items.none { it.id == new.id } }
        totalCount = page.totalCount
        hasMore = page.hasMore
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        if (requestGeneration == generation) loadMoreError = e.toUiText()
      } finally {
        if (requestGeneration == generation) loadingMore = false
      }
    }
  }

  /** „Zkusit znovu" pod seznamem, nebo návrat signálu po neúspěšném donačtení. */
  fun retryLoadMore() {
    loadMoreError = null
    loadMore()
  }

  /**
   * Číselník zemí a kořenové kategorie pro panel nastavení. Výpadek zemí nevadí (zůstane
   * statický seznam), výpadek kategorií panel ukáže s „Zkusit znovu" — bez nich nejde vybrat.
   * Uložené slugy, které číselník nezná, se zahodí ([knownCategoryChoices]).
   */
  fun loadOptions() {
    if (categoriesLoading) return
    categoriesLoading = true
    categoriesError = null
    viewModelScope.launch {
      runCatching { graphQlClient.countries() }.onSuccess { list ->
        if (list.isNotEmpty()) knownCountries = list.map { it.code }
        countryStore.applyCountries(list)
      }
      try {
        val roots = rootCategories(graphQlClient.categories())
        rootCategories = roots
        val kept = knownCategoryChoices(filterStore.categories, roots)
        if (kept != filterStore.categories) {
          applySourceFilter(countries.toSet(), kept)
        }
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        categoriesError = e.toUiText()
      } finally {
        categoriesLoading = false
      }
    }
  }

  /**
   * Načte sekci „Týká se tvého zboží". Volá ji obrazovka, když ví, že je uživatel přihlášený
   * (`AuthRepository.isLoggedIn`, nikdy podle access tokenu). Bez platného tokenu (obnova
   * neprošla) se dotaz neposílá: server by ho odbavil jako anonyma a prázdný seznam by tvrdil,
   * že se uživatele nic netýká.
   */
  fun loadOwn() {
    ownLoading = true
    ownError = null
    val requestGeneration = ++ownGeneration
    ownJob?.cancel()
    val requestedCategories = categories
    ownJob = viewModelScope.launch {
      try {
        if (auth.validAccessToken() == null) {
          if (requestGeneration != ownGeneration) return@launch
          // Odhlášení (obnovu odmítl server) sekci schová samo přes isLoggedIn; jinak je to
          // výpadek obnovy — chyba s „Zkusit znovu", ne tiché „nic se tě netýká".
          if (auth.isLoggedIn.value) ownError = UiText.Res(R.string.notices_own_session_error)
          return@launch
        }
        withContext(Dispatchers.IO) { noticePrefs.claimOwner(auth.currentUserUid()) }
        if (!seenBeforeRead) {
          seenBefore = noticePrefs.ownLastSeenAt
          seenBeforeRead = true
        }
        val groups = groupOwnMatches(graphQlClient.myNoticeMatches(since = null, categories = requestedCategories))
        if (requestGeneration != ownGeneration) return@launch
        ownGroups = groups
        ownNewIds = newOwnNoticeIds(groups, seenBefore)
        ownLoaded = true
        // Co uživatel viděl tady, mu denní kontrola už neoznámí (notice/NoticeWork.kt).
        noticePrefs.markOwnSeen(Instant.now(), groups.map { it.notice.id })
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        if (requestGeneration == ownGeneration) ownError = e.toUiText()
      } finally {
        if (requestGeneration == ownGeneration) ownLoading = false
      }
    }
  }

  /** Odhlášení za běhu — sekce s cizími daty nesmí zůstat viset. */
  fun clearOwn() {
    ownJob?.cancel()
    ownGeneration++
    ownGroups = emptyList()
    ownNewIds = emptySet()
    ownLoaded = false
    ownLoading = false
    ownError = null
  }
}
