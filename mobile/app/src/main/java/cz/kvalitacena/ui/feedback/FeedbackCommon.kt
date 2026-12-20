package cz.kvalitacena.ui.feedback

import android.os.Build
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Badge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import cz.kvalitacena.BuildConfig
import cz.kvalitacena.R
import cz.kvalitacena.network.FeedbackTechInfoInput
import cz.kvalitacena.ui.common.StateMessage
import cz.kvalitacena.ui.common.openUrl
import cz.kvalitacena.ui.settings.currentAppLang
import cz.kvalitacena.ui.theme.Spacing

/**
 * Zpětná vazba je jen pro přihlášené (docs/soukromi.md, „Zpětná vazba") — vysvětlení proč,
 * přechod na přihlášení a pro toho, kdo účet nechce, odkaz na GitHub Issues.
 */
@Composable
fun FeedbackLoginRequired(githubUrl: String?, onOpenAccount: () -> Unit) {
  val context = LocalContext.current
  StateMessage(
    title = stringResource(R.string.feedback_login_title),
    text = stringResource(R.string.feedback_login_text),
    actionLabel = stringResource(R.string.feedback_login_action),
    onAction = onOpenAccount,
    secondaryLabel = githubUrl?.let { stringResource(R.string.feedback_github_link) },
    onSecondary = githubUrl?.let { url -> { openExternal(context, url) } },
  )
}

/** Odkaz na GitHub Issues projektu pro technicky zdatné — URL z konfigurace serveru (`feedbackSettings`). */
@Composable
fun FeedbackGithubSection(url: String, modifier: Modifier = Modifier) {
  val context = LocalContext.current
  Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Text(
      stringResource(R.string.feedback_github_text),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    TextButton(onClick = { openExternal(context, url) }) {
      Text(stringResource(R.string.feedback_github_link))
    }
  }
}

/** Odznak s počtem nepřečtených odpovědí — čtečka obrazovky přečte celou větu, ne holé číslo. */
@Composable
fun FeedbackUnreadBadge(count: Int, modifier: Modifier = Modifier) {
  val description = pluralStringResource(R.plurals.feedback_unread_count, count, count)
  Badge(modifier = modifier.semantics { contentDescription = description }) {
    Text(if (count > 99) "99+" else count.toString())
  }
}

/**
 * Technické údaje, které se s novou zprávou pošlou, když je uživatel nechá zaškrtnuté — a nic
 * víc: žádný model zařízení ani identifikátor. Platformu doplní server z hlavičky X-Client-Kind.
 */
@Composable
fun currentFeedbackTechInfo(): FeedbackTechInfoInput = FeedbackTechInfoInput(
  appVersion = BuildConfig.VERSION_NAME,
  os = "Android ${Build.VERSION.RELEASE}",
  locale = currentAppLang().tag,
)

/** Hodnota platformy, kterou server k technickým údajům uloží za Android (`ClientKind.ANDROID`). */
const val FEEDBACK_PLATFORM_ANDROID = "Android"

private fun openExternal(context: android.content.Context, url: String) {
  // Telefon bez prohlížeče (typicky emulátor bez Chrome) — odkaz prostě nic neudělá.
  runCatching { openUrl(context, url) }
}
