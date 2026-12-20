package cz.kvalitacena.ui.feedback

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.feedback.FeedbackPrefs
import cz.kvalitacena.feedback.refreshSettings
import cz.kvalitacena.network.CreateFeedbackThreadInput
import cz.kvalitacena.network.FeedbackTechInfoInput
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.toUiText
import kotlinx.coroutines.launch

/**
 * Nová zpráva zpětné vazby: typ, předmět, text, souhlas s technickými údaji (výchozí zapnutý)
 * a volitelně záznam o posledním pádu (výchozí vypnutý, docs/soukromi.md „Zpětná vazba").
 * Limity bere z `feedbackSettings` (bez signálu z poslední známé hodnoty) — psát jde i offline,
 * odeslat až se signálem.
 *
 * [pendingCrashReport] je záznam z `CrashReporter`, `null` = žádný pád nečeká (obvyklý případ);
 * [clearCrashReport] ho po úspěšném odeslání smaže, ať appka tentýž pád nenabízí znovu.
 */
class FeedbackNewThreadViewModel(
  private val graphQlClient: GraphQlClient,
  private val feedbackPrefs: FeedbackPrefs,
  val pendingCrashReport: String?,
  private val clearCrashReport: () -> Unit,
) : ViewModel() {

  var settings by mutableStateOf(feedbackPrefs.settings)
    private set

  var type by mutableStateOf<String?>(null)
  var subject by mutableStateOf("")
  var body by mutableStateOf("")
  var attachTechInfo by mutableStateOf(true)
  var attachCrashReport by mutableStateOf(false)

  var submitting by mutableStateOf(false)
    private set
  var submitError by mutableStateOf<UiText?>(null)
    private set

  /** Id založeného vlákna — signál pro obrazovku, ať přejde na jeho detail. */
  var createdThreadId by mutableStateOf<String?>(null)
    private set

  init {
    viewModelScope.launch { settings = feedbackPrefs.refreshSettings(graphQlClient) }
  }

  val subjectValid: Boolean
    get() = isFeedbackSubjectValid(subject, settings.minSubjectLength, settings.maxSubjectLength)

  val bodyValid: Boolean get() = isFeedbackBodyValid(body, settings.maxBodyLength)

  val canSubmit: Boolean get() = type != null && subjectValid && bodyValid && !submitting

  val hasUnsavedChanges: Boolean
    get() = createdThreadId == null && (type != null || subject.isNotBlank() || body.isNotBlank())

  /**
   * Zaškrtnutý záznam o pádu se do zprávy nevejde (text je u limitu) — obrazovka upozorní
   * a záznam se po odeslání nesmaže, protože by odešel jen text uživatele.
   */
  fun crashReportDoesNotFit(crashHeader: String): Boolean {
    val report = pendingCrashReport ?: return false
    return attachCrashReport && !crashReportFits(body, report, crashHeader, settings.maxBodyLength)
  }

  /** Text první zprávy tak, jak odejde — se záznamem o pádu jen po výslovném zaškrtnutí. */
  fun bodyToSend(crashHeader: String): String {
    val report = pendingCrashReport
    return if (attachCrashReport && report != null) {
      feedbackBodyWithCrashReport(body, report, crashHeader, settings.maxBodyLength)
    } else {
      body.trim()
    }
  }

  /** [techInfo] se pošle jen se zaškrtnutým „Přiložit technické údaje" — jinak nic. */
  fun submit(techInfo: FeedbackTechInfoInput, crashHeader: String) {
    val selectedType = type ?: return
    if (!canSubmit) return
    // Smazat jen záznam, který opravdu odešel — ne ten, který se do textu nevešel.
    val withCrashReport = attachCrashReport && pendingCrashReport != null && !crashReportDoesNotFit(crashHeader)
    submitting = true
    submitError = null
    viewModelScope.launch {
      try {
        val created = graphQlClient.createFeedbackThread(
          CreateFeedbackThreadInput(
            type = selectedType,
            subject = normalizeFeedbackSubject(subject),
            body = bodyToSend(crashHeader),
            techInfo = if (attachTechInfo) techInfo else null,
          ),
        )
        if (withCrashReport) clearCrashReport()
        createdThreadId = created.id
      } catch (e: Exception) {
        submitError = e.toUiText()
      } finally {
        submitting = false
      }
    }
  }
}
