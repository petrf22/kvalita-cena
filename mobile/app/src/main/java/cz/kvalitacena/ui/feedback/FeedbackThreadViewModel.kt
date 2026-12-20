package cz.kvalitacena.ui.feedback

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.feedback.FeedbackPrefs
import cz.kvalitacena.feedback.FeedbackUnreadCounter
import cz.kvalitacena.feedback.refreshSettings
import cz.kvalitacena.network.FeedbackThreadDetail
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.toUiText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/**
 * Detail vlastního vlákna zpětné vazby: konverzace, odpověď (dokud `canReply`) a skutečné
 * smazání. Otevření vlákno na serveru označí za přečtené, proto se po načtení obnovuje odznak.
 *
 * Při odhlášení nebo změně účtu zahodí konverzaci i rozepsanou odpověď ([FeedbackAccountGuard]).
 */
class FeedbackThreadViewModel(
  private val graphQlClient: GraphQlClient,
  private val threadId: String,
  private val feedbackPrefs: FeedbackPrefs,
  private val unreadCounter: FeedbackUnreadCounter,
  isLoggedIn: StateFlow<Boolean>,
  currentUserUid: () -> String?,
) : ViewModel() {

  private var jobs = mutableListOf<Job>()
  private val accountGuard = FeedbackAccountGuard(viewModelScope, isLoggedIn, currentUserUid, ::clearPrivateData)

  var settings by mutableStateOf(feedbackPrefs.settings)
    private set

  var thread by mutableStateOf<FeedbackThreadDetail?>(null)
    private set
  var loading by mutableStateOf(false)
    private set
  var error by mutableStateOf<UiText?>(null)
    private set

  var reply by mutableStateOf("")
  var sending by mutableStateOf(false)
    private set
  var replyError by mutableStateOf<UiText?>(null)
    private set

  var deleting by mutableStateOf(false)
    private set
  var deleteError by mutableStateOf<UiText?>(null)
    private set

  /** Vlákno je smazané — signál pro obrazovku, ať se vrátí na seznam. */
  var deleted by mutableStateOf(false)
    private set

  init {
    viewModelScope.launch { settings = feedbackPrefs.refreshSettings(graphQlClient) }
  }

  val replyValid: Boolean get() = isFeedbackBodyValid(reply, settings.maxBodyLength)

  fun load() {
    if (loading) return
    loading = true
    error = null
    jobs += viewModelScope.launch {
      try {
        accountGuard.beforeLoad()
        thread = graphQlClient.myFeedbackThread(threadId)
        // Otevření = přečtení (server) — odznak v Nastavení a ve spodní liště má zmizet hned.
        unreadCounter.refresh()
      } catch (e: Exception) {
        if (e is CancellationException) throw e
        error = e.toUiText()
      } finally {
        loading = false
      }
    }
  }

  fun sendReply() {
    if (!replyValid || sending) return
    sending = true
    replyError = null
    jobs += viewModelScope.launch {
      try {
        thread = graphQlClient.replyFeedbackThread(threadId, reply.trim())
        reply = ""
      } catch (e: Exception) {
        replyError = e.toUiText()
      } finally {
        sending = false
      }
    }
  }

  fun delete() {
    if (deleting) return
    deleting = true
    deleteError = null
    jobs += viewModelScope.launch {
      try {
        graphQlClient.deleteFeedbackThread(threadId)
        // Smazané vlákno mohlo mít nepřečtené odpovědi.
        unreadCounter.refresh()
        deleted = true
      } catch (e: Exception) {
        deleteError = e.toUiText()
      } finally {
        deleting = false
      }
    }
  }

  /** Odhlášení nebo jiný účet: zrušit rozběhnuté požadavky a zahodit vše, co patřilo účtu. */
  private fun clearPrivateData() {
    jobs.forEach { it.cancel() }
    jobs = mutableListOf()
    thread = null
    reply = ""
    replyError = null
    deleteError = null
    error = null
    loading = false
    sending = false
    deleting = false
  }
}
