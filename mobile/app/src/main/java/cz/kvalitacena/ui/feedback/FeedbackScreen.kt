package cz.kvalitacena.ui.feedback

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.FeedbackThreadSummary
import cz.kvalitacena.ui.common.OfflineBanner
import cz.kvalitacena.ui.common.StateMessage
import cz.kvalitacena.ui.common.formatRelativeDate
import cz.kvalitacena.ui.common.openUrl
import cz.kvalitacena.ui.theme.Spacing

/**
 * „Zpětná vazba" — seznam vlastních soukromých vláken uživatel ↔ správce (docs/soukromi.md,
 * „Zpětná vazba") se stavem a odznakem nepřečtených odpovědí, vstup do nové zprávy a odkaz na
 * GitHub Issues. Jen pro přihlášené; nepřihlášený dostane vysvětlení a cestu k přihlášení.
 * Webový protějšek: `frontend/src/app/features/feedback/`.
 */
@Composable
fun FeedbackScreen(
  onNewThread: () -> Unit,
  onOpenThread: (String) -> Unit,
  onOpenAccount: () -> Unit,
) {
  val viewModel: FeedbackViewModel = viewModel(
    factory = viewModelFactory {
      initializer {
        FeedbackViewModel(
          AppContainer.graphQlClient,
          AppContainer.feedbackPrefs,
          AppContainer.feedbackUnread,
          AppContainer.authRepository.isLoggedIn,
          AppContainer.authRepository::currentUserUid,
        )
      }
    },
  )
  val sessionKnown by AppContainer.authRepository.sessionKnown.collectAsState()
  val isLoggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()
  val online by AppContainer.networkMonitor.online.collectAsState()

  LaunchedEffect(Unit) { viewModel.loadSettings() }
  // Při každém vstupu (i po návratu z vlákna) — nepřečtené a stav se mezitím mění.
  LaunchedEffect(isLoggedIn) { if (isLoggedIn) viewModel.refresh() }
  // Po návratu signálu načíst, co offline nešlo.
  LaunchedEffect(online) { if (online && isLoggedIn && viewModel.error != null) viewModel.refresh() }

  when {
    !sessionKnown -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    !isLoggedIn -> Column(Modifier.fillMaxSize()) {
      if (!online) OfflineBanner(stringResource(R.string.feedback_offline_banner))
      FeedbackLoginRequired(githubUrl = viewModel.githubIssuesUrl, onOpenAccount = onOpenAccount)
    }
    else -> FeedbackThreadList(viewModel, online, onNewThread, onOpenThread)
  }
}

@Composable
private fun FeedbackThreadList(
  viewModel: FeedbackViewModel,
  online: Boolean,
  onNewThread: () -> Unit,
  onOpenThread: (String) -> Unit,
) {
  val context = LocalContext.current
  val githubUrl = viewModel.githubIssuesUrl
  val total = viewModel.totalCount

  Column(Modifier.fillMaxSize()) {
    if (!online) OfflineBanner(stringResource(R.string.feedback_offline_banner))
    when {
      total == null && viewModel.error == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
      }
      total == null -> StateMessage(
        title = stringResource(if (online) R.string.feedback_error_title else R.string.feedback_offline_title),
        text = if (online) viewModel.error?.asString() else stringResource(R.string.feedback_offline_text),
        actionLabel = stringResource(R.string.common_retry),
        onAction = { viewModel.refresh() },
      )
      total == 0 && viewModel.items.isEmpty() -> StateMessage(
        title = stringResource(R.string.feedback_empty_title),
        text = stringResource(if (viewModel.canWrite) R.string.feedback_empty_text else R.string.feedback_unavailable),
        actionLabel = if (viewModel.canWrite) stringResource(R.string.feedback_new_thread) else null,
        onAction = if (viewModel.canWrite) onNewThread else null,
        secondaryLabel = githubUrl?.let { stringResource(R.string.feedback_github_link) },
        onSecondary = githubUrl?.let { url -> { runCatching { openUrl(context, url) } } },
      )
      else -> LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(Spacing.lg),
        verticalArrangement = Arrangement.spacedBy(Spacing.sm),
      ) {
        item {
          Text(
            stringResource(R.string.feedback_intro),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        item {
          if (viewModel.canWrite) {
            Button(onClick = onNewThread, modifier = Modifier.fillMaxWidth()) {
              Text(stringResource(R.string.feedback_new_thread))
            }
          } else {
            // Zablokovaná funkce: neutrálně, bez důvodu (zadání) — vlákna jde dál číst i smazat.
            Text(stringResource(R.string.feedback_unavailable), style = MaterialTheme.typography.bodyMedium)
          }
        }
        if (viewModel.loading) {
          item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        }
        viewModel.error?.let { message ->
          item {
            Text(message.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
          }
        }
        items(viewModel.items, key = { it.id }) { thread ->
          FeedbackThreadRow(thread, onClick = { onOpenThread(thread.id) })
        }
        if (viewModel.hasMore) {
          item {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
              if (viewModel.loadingMore) {
                CircularProgressIndicator()
              } else {
                OutlinedButton(onClick = { viewModel.loadMore() }) {
                  Text(stringResource(R.string.feedback_load_more))
                }
              }
            }
          }
        }
        githubUrl?.let { url ->
          item { FeedbackGithubSection(url, modifier = Modifier.padding(top = Spacing.lg)) }
        }
      }
    }
  }
}

@Composable
private fun FeedbackThreadRow(thread: FeedbackThreadSummary, onClick: () -> Unit) {
  val unread = thread.unreadCount > 0
  OutlinedCard(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
      Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalAlignment = Alignment.CenterVertically) {
        // Předmět je text od uživatele — vždy jen prostý Text, nikdy HTML (docs/soukromi.md).
        Text(
          thread.subject,
          style = MaterialTheme.typography.titleSmall,
          fontWeight = if (unread) FontWeight.SemiBold else null,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
          modifier = Modifier.weight(1f),
        )
        if (unread) FeedbackUnreadBadge(thread.unreadCount)
      }
      Text(
        listOfNotNull(
          feedbackTypeLabel(thread.type),
          feedbackStatusLabel(thread.status),
          formatRelativeDate(thread.lastActivityAt),
        ).joinToString(" · "),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}
