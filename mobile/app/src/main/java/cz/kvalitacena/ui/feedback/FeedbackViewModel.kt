package cz.kvalitacena.ui.feedback

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.feedback.FeedbackPrefs
import cz.kvalitacena.feedback.FeedbackUnreadCounter
import cz.kvalitacena.feedback.refreshSettings
import cz.kvalitacena.network.FeedbackThreadSummary
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.toUiText
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

private const val PAGE_SIZE = 20

/** Strop `first` na serveru (`FeedbackThreadService.MAX_FIRST`) — obnova seznamu nesmí žádat víc. */
private const val MAX_PAGE_SIZE = 50

/**
 * Seznam vlastních vláken zpětné vazby (docs/soukromi.md, „Zpětná vazba"). Načítá se při každém
 * vstupu na obrazovku (návrat z vlákna mění nepřečtené i stav) a celkový počet nepřečtených
 * rovnou předává odznaku ([FeedbackUnreadCounter.set]). Při odhlášení nebo změně účtu seznam
 * zahodí ([FeedbackAccountGuard]).
 */
class FeedbackViewModel(
  private val graphQlClient: GraphQlClient,
  private val feedbackPrefs: FeedbackPrefs,
  private val unreadCounter: FeedbackUnreadCounter,
  isLoggedIn: StateFlow<Boolean>,
  currentUserUid: () -> String?,
) : ViewModel() {

  private var jobs = mutableListOf<Job>()
  private val accountGuard = FeedbackAccountGuard(viewModelScope, isLoggedIn, currentUserUid, ::clearPrivateData)

  var settings by mutableStateOf(feedbackPrefs.settings)
    private set

  var items by mutableStateOf<List<FeedbackThreadSummary>>(emptyList())
    private set

  /** `null` = seznam se ještě ani jednou nenačetl (pak se chyba ukazuje přes celou obrazovku). */
  var totalCount by mutableStateOf<Int?>(null)
    private set
  var hasMore by mutableStateOf(false)
    private set

  /** `false` = funkce je uživateli zablokovaná — obrazovka ukáže neutrální hlášku bez důvodu. */
  var canWrite by mutableStateOf(true)
    private set

  var loading by mutableStateOf(false)
    private set
  var loadingMore by mutableStateOf(false)
    private set
  var error by mutableStateOf<UiText?>(null)
    private set

  /** GitHub odkaz a limity — i pro nepřihlášeného, `feedbackSettings` je veřejné. */
  fun loadSettings() {
    viewModelScope.launch { settings = feedbackPrefs.refreshSettings(graphQlClient) }
  }

  /**
   * Načte znovu první stránku — tolik položek, kolik už je vidět, ať se po návratu z vlákna
   * neztratí „Načíst další". Dosavadní položky zůstávají vidět, dokud nepřijdou nové.
   */
  fun refresh() {
    // Běžící načtení dodá stejný výsledek — druhé by jen zdvojilo request.
    if (loading) return
    loading = true
    error = null
    jobs += viewModelScope.launch {
      try {
        accountGuard.beforeLoad()
        val page = graphQlClient.myFeedbackThreads(first = items.size.coerceIn(PAGE_SIZE, MAX_PAGE_SIZE), offset = 0)
        items = page.items
        totalCount = page.totalCount
        hasMore = page.hasMore
        canWrite = page.canWrite
        unreadCounter.set(page.unreadCount)
      } catch (e: Exception) {
        // Obrazovka zanikla (zrušený viewModelScope) — žádná chyba k hlášení.
        if (e is CancellationException) throw e
        error = e.toUiText()
      } finally {
        loading = false
      }
    }
  }

  fun loadMore() {
    if (loadingMore || !hasMore) return
    loadingMore = true
    error = null
    jobs += viewModelScope.launch {
      try {
        val page = graphQlClient.myFeedbackThreads(first = PAGE_SIZE, offset = items.size)
        // Mezi stránkami mohlo vlákno poskočit dopředu (nová aktivita) — bez duplicit podle id.
        val known = items.map { it.id }.toSet()
        items = items + page.items.filter { it.id !in known }
        totalCount = page.totalCount
        hasMore = page.hasMore
        canWrite = page.canWrite
        unreadCounter.set(page.unreadCount)
      } catch (e: Exception) {
        if (e is CancellationException) throw e
        error = e.toUiText()
      } finally {
        loadingMore = false
      }
    }
  }

  /** Odhlášení nebo jiný účet: zrušit rozběhnuté načítání a zahodit seznam předchozího účtu. */
  private fun clearPrivateData() {
    jobs.forEach { it.cancel() }
    jobs = mutableListOf()
    items = emptyList()
    totalCount = null
    hasMore = false
    canWrite = true
    error = null
    loading = false
    loadingMore = false
  }

  val githubIssuesUrl: String? get() = settings.githubIssuesUrl?.takeIf { it.isNotBlank() }
}
