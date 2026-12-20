package cz.kvalitacena.feedback

import cz.kvalitacena.network.FeedbackSettings

/**
 * Výchozí konfigurace zpětné vazby — zrcadlí `app.feedback.*` v backendovém `application.yml`.
 * Platí, dokud appka `feedbackSettings` ani jednou nenačetla (první spuštění bez signálu); jinak
 * se bere poslední známá hodnota ze serveru ([FeedbackPrefs.settings]). Server zůstává
 * autoritativní: limity formuláře tu jen brání zjevně marnému odeslání.
 */
val DEFAULT_FEEDBACK_SETTINGS = FeedbackSettings(
  githubIssuesUrl = null,
  minSubjectLength = 3,
  maxSubjectLength = 120,
  maxBodyLength = 2000,
  maxRatingCommentLength = 300,
  promptAfterUses = 5,
  promptAfterDays = 14,
  promptSnoozeDays = 30,
  promptMaxDismissals = 2,
)

private const val DAY_MILLIS = 24L * 60 * 60 * 1000

/**
 * Lokální stav nenápadné výzvy ke zpětné vazbě (docs/soukromi.md, „Zpětná vazba": stav drží
 * jen klient). [done] = uživatel ohodnotil nebo šel psát připomínku — výzva se už neukáže.
 */
data class FeedbackPromptState(
  val done: Boolean,
  val dismissals: Int,
  val snoozedUntilMillis: Long,
  val savedPriceCount: Int,
  val firstLaunchAtMillis: Long,
)

/**
 * Ukázat výzvu? Nikdy po [FeedbackPromptState.done], po `promptMaxDismissals` odmítnutích ani
 * během odkladu; jinak jakmile uživatel uložil aspoň `promptAfterUses` cen NEBO od prvního
 * spuštění uplynulo `promptAfterDays` dní. Čistá funkce mimo Android — stav i čas dodá volající.
 */
fun shouldShowFeedbackPrompt(state: FeedbackPromptState, settings: FeedbackSettings, nowMillis: Long): Boolean {
  if (state.done) return false
  if (state.dismissals >= settings.promptMaxDismissals) return false
  if (nowMillis < state.snoozedUntilMillis) return false
  val usedEnough = state.savedPriceCount >= settings.promptAfterUses
  val longEnough = nowMillis - state.firstLaunchAtMillis >= settings.promptAfterDays * DAY_MILLIS
  return usedEnough || longEnough
}

/** Do kdy „Teď ne" výzvu odloží. */
fun feedbackPromptSnoozedUntil(nowMillis: Long, settings: FeedbackSettings): Long =
  nowMillis + settings.promptSnoozeDays * DAY_MILLIS
