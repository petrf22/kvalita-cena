package cz.kvalitacena.ui.feedback

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.BuildConfig
import cz.kvalitacena.feedback.FeedbackPrefs
import cz.kvalitacena.feedback.feedbackPromptSnoozedUntil
import cz.kvalitacena.feedback.refreshSettings
import cz.kvalitacena.feedback.shouldShowFeedbackPrompt
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.toUiText
import kotlinx.coroutines.launch

/** Jak stará smí být `feedbackSettings` v paměti, než ji výzva načte znovu. */
private const val SETTINGS_MAX_AGE_MILLIS = 60L * 60 * 1000

/**
 * Nenápadná výzva ke zpětné vazbě na úvodní obrazovce Hledání — malá karta, ne dialog, a nikdy
 * neblokuje práci. Kdy se ukáže, rozhoduje [shouldShowFeedbackPrompt] nad lokálním stavem
 * ([FeedbackPrefs]) a prahy z `feedbackSettings`; na server jde jen samotné 👍/👎, bez vazby na
 * uživatele (docs/soukromi.md, „Zpětná vazba").
 */
class FeedbackPromptViewModel(
  private val graphQlClient: GraphQlClient,
  private val feedbackPrefs: FeedbackPrefs,
  private val now: () -> Long = System::currentTimeMillis,
) : ViewModel() {

  enum class Step { HIDDEN, ASK, COMMENT, THANKS }

  var step by mutableStateOf(Step.HIDDEN)
    private set

  /** `UP`/`DOWN` po klepnutí na 👍/👎, dokud se hodnocení neodešle. */
  var rating by mutableStateOf<String?>(null)
    private set
  var comment by mutableStateOf("")
  var sending by mutableStateOf(false)
    private set
  var error by mutableStateOf<UiText?>(null)
    private set

  val maxCommentLength: Int get() = feedbackPrefs.settings.maxRatingCommentLength

  val commentValid: Boolean get() = isFeedbackRatingCommentValid(comment, maxCommentLength)

  /**
   * Volá se při každém vstupu na úvodní obrazovku: mezitím mohl uživatel uložit další cenu
   * nebo uplynout odklad. Rozepsané hodnocení se nepřepisuje. Prahy jdou nejdřív z poslední
   * známé konfigurace (bez čekání na síť), čerstvá se dotáhne na pozadí.
   */
  fun evaluate() {
    if (step == Step.COMMENT || step == Step.THANKS) return
    step = if (shouldShow()) Step.ASK else Step.HIDDEN
    val state = feedbackPrefs.promptState()
    val stale = now() - feedbackPrefs.settingsFetchedAtMillis > SETTINGS_MAX_AGE_MILLIS
    // Hotovou výzvu už žádná konfigurace neoživí — zbytečný request.
    if (!state.done && stale) {
      viewModelScope.launch {
        feedbackPrefs.refreshSettings(graphQlClient)
        if (step == Step.ASK || step == Step.HIDDEN) step = if (shouldShow()) Step.ASK else Step.HIDDEN
      }
    }
  }

  private fun shouldShow(): Boolean =
    shouldShowFeedbackPrompt(feedbackPrefs.promptState(), feedbackPrefs.settings, now())

  fun choose(value: String) {
    rating = value
    error = null
    step = Step.COMMENT
  }

  fun backToAsk() {
    rating = null
    comment = ""
    error = null
    step = Step.ASK
  }

  fun send() {
    val value = rating ?: return
    if (!commentValid || sending) return
    sending = true
    error = null
    viewModelScope.launch {
      try {
        graphQlClient.submitFeedbackRating(value, comment.trim().ifBlank { null }, BuildConfig.VERSION_NAME)
        feedbackPrefs.markPromptDone()
        step = Step.THANKS
      } catch (e: Exception) {
        error = e.toUiText()
      } finally {
        sending = false
      }
    }
  }

  /** „Napsat připomínku" — výzva splnila účel a už se neukáže. */
  fun writeFeedback() {
    feedbackPrefs.markPromptDone()
    step = Step.HIDDEN
  }

  /** „Teď ne" — odklad o `promptSnoozeDays`; po `promptMaxDismissals` odmítnutích konec. */
  fun later() {
    feedbackPrefs.snoozePrompt(feedbackPromptSnoozedUntil(now(), feedbackPrefs.settings))
    step = Step.HIDDEN
  }

  fun closeThanks() {
    step = Step.HIDDEN
  }
}
