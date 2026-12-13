package cz.kvalitacena.ui.notices

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.sentimentOfKind
import cz.kvalitacena.ui.common.toUiText
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private const val PAGE_SIZE = 20

/**
 * Seznam aktivních upozornění ke zboží (`productNotices`, docs/upozorneni.md) s filtrem druhu
 * a sentimentu a stránkováním. Veřejný dotaz — anonym vidí totéž co přihlášený, takže tu nehrozí
 * past prošlého tokenu (anonymní odpověď = správná odpověď).
 *
 * Bez offline cache, stejně jako detail zboží: upozornění se mění (stažení moderátorem ho má
 * okamžitě skrýt, docs/upozorneni.md, „Zásady"), takže stará kopie z telefonu by mohla ukazovat
 * stažené upozornění. Bez signálu obrazovka řekne, že se seznam načte po připojení, a jakmile
 * se signál vrátí, načte ho sama (NoticeListScreen).
 */
class NoticeListViewModel(private val graphQlClient: GraphQlClient) : ViewModel() {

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

  val hasFilter: Boolean get() = sentiment != null || kind != null

  /**
   * Pořadí načtení: odpověď, která mezitím zastarala (rychlé přepnutí filtru), se zahodí, ať do
   * seznamu jednoho filtru nedorazí položky jiného — stejný vzor jako ReceiptListViewModel.
   */
  private var generation = 0
  private var loadJob: Job? = null
  private var loadMoreJob: Job? = null

  init {
    refresh()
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
    loadJob = viewModelScope.launch {
      try {
        val page = graphQlClient.productNotices(requestedKind, requestedSentiment, first = PAGE_SIZE, offset = 0)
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
    loadMoreJob = viewModelScope.launch {
      try {
        val page = graphQlClient.productNotices(requestedKind, requestedSentiment, first = PAGE_SIZE, offset = offset)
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
}
