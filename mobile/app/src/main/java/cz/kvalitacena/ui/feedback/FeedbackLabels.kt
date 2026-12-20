package cz.kvalitacena.ui.feedback

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cz.kvalitacena.R

/**
 * Popisky typu a stavu vlákna zpětné vazby (`FeedbackThreadType`/`FeedbackThreadStatus`) —
 * stejný vzor jako `ui/common/PriceKindLabels.kt`. Neznámá hodnota (server přidal novou dřív,
 * než se vydala appka; appka enumy ze schématu netypuje, docs/lokalizace.md) vrací `null`
 * a obrazovka popisek prostě vynechá — vymyšlený „jiný" by lhal.
 */
@StringRes
private fun feedbackTypeLabelRes(type: String): Int? = when (type) {
  "BUG" -> R.string.feedback_type_bug
  "IDEA" -> R.string.feedback_type_idea
  "QUESTION" -> R.string.feedback_type_question
  "PRAISE" -> R.string.feedback_type_praise
  else -> null
}

@StringRes
private fun feedbackStatusLabelRes(status: String): Int? = when (status) {
  "NEW" -> R.string.feedback_status_new
  "READ" -> R.string.feedback_status_read
  "ANSWERED" -> R.string.feedback_status_answered
  "RESOLVED" -> R.string.feedback_status_resolved
  "CLOSED" -> R.string.feedback_status_closed
  else -> null
}

@Composable
fun feedbackTypeLabel(type: String): String? = feedbackTypeLabelRes(type)?.let { stringResource(it) }

@Composable
fun feedbackStatusLabel(status: String): String? = feedbackStatusLabelRes(status)?.let { stringResource(it) }

/** Nabídka typů v nové zprávě — pořadí jako v zadání (Chyba / Nápad / Dotaz / Pochvala). */
val FEEDBACK_THREAD_TYPES = listOf("BUG", "IDEA", "QUESTION", "PRAISE")

/** Hodnocení z nenápadné výzvy (`FeedbackRatingValue`). */
const val FEEDBACK_RATING_UP = "UP"
const val FEEDBACK_RATING_DOWN = "DOWN"
