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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.FeedbackMessage
import cz.kvalitacena.network.FeedbackThreadDetail
import cz.kvalitacena.ui.common.OfflineBanner
import cz.kvalitacena.ui.common.StateMessage
import cz.kvalitacena.ui.common.formatRelativeDate
import cz.kvalitacena.ui.navigation.ReportUnsavedChanges
import cz.kvalitacena.ui.theme.Spacing

/** Šířka bubliny zprávy vůči obrazovce — poměr rozvržení, ne rozestup ze škály `Spacing`. */
private const val MESSAGE_WIDTH_FRACTION = 0.85f

/**
 * Detail vlastního vlákna zpětné vazby (docs/soukromi.md, „Zpětná vazba") — konverzace se
 * správcem, odpověď dokud vlákno není uzavřené a skutečné smazání s potvrzením. Texty zpráv
 * jsou vždy jen prostý [Text], nikdy HTML.
 */
@Composable
fun FeedbackThreadScreen(
  threadId: String,
  onDeleted: () -> Unit,
  onBack: () -> Unit,
  onOpenAccount: () -> Unit,
) {
  val viewModel: FeedbackThreadViewModel = viewModel(
    key = "feedback-thread-$threadId",
    factory = viewModelFactory {
      initializer {
        FeedbackThreadViewModel(
          AppContainer.graphQlClient,
          threadId,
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
  var confirmDelete by rememberSaveable { mutableStateOf(false) }

  ReportUnsavedChanges(viewModel.reply.isNotBlank() && !viewModel.deleted)
  LaunchedEffect(isLoggedIn) { if (isLoggedIn) viewModel.load() }
  LaunchedEffect(online) { if (online && isLoggedIn && viewModel.error != null) viewModel.load() }
  LaunchedEffect(viewModel.deleted) { if (viewModel.deleted) onDeleted() }

  when {
    !sessionKnown -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    !isLoggedIn -> FeedbackLoginRequired(
      githubUrl = viewModel.settings.githubIssuesUrl?.takeIf { it.isNotBlank() },
      onOpenAccount = onOpenAccount,
    )
    else -> Column(Modifier.fillMaxSize()) {
      if (!online) OfflineBanner(stringResource(R.string.feedback_offline_banner))
      val thread = viewModel.thread
      when {
        thread == null && viewModel.error == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
          CircularProgressIndicator()
        }
        // Cizí nebo smazané vlákno server hlásí jako neexistující — text chyby to řekne sám.
        thread == null -> StateMessage(
          title = stringResource(if (online) R.string.feedback_thread_error_title else R.string.feedback_offline_title),
          text = if (online) viewModel.error?.asString() else stringResource(R.string.feedback_offline_text),
          actionLabel = stringResource(R.string.common_retry),
          onAction = { viewModel.load() },
          secondaryLabel = stringResource(R.string.common_back),
          onSecondary = onBack,
        )
        else -> ThreadContent(viewModel, thread, online, onDelete = { confirmDelete = true })
      }
    }
  }

  if (confirmDelete) {
    AlertDialog(
      onDismissRequest = { confirmDelete = false },
      title = { Text(stringResource(R.string.feedback_delete_title)) },
      text = { Text(stringResource(R.string.feedback_delete_text)) },
      confirmButton = {
        TextButton(onClick = { viewModel.delete(); confirmDelete = false }) {
          Text(stringResource(R.string.common_delete))
        }
      },
      dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.common_cancel)) } },
    )
  }
}

@Composable
private fun ThreadContent(
  viewModel: FeedbackThreadViewModel,
  thread: FeedbackThreadDetail,
  online: Boolean,
  onDelete: () -> Unit,
) {
  val listState = rememberLazyListState()
  // Odpověď správce je na konci — po otevření ji ukázat, ne nechat uživatele hledat (jen jednou,
  // ne po každém odeslání nebo návratu).
  var scrolledToEnd by rememberSaveable(thread.id) { mutableStateOf(false) }
  val firstMessageIndex = if (thread.techInfo != null) 2 else 1
  LaunchedEffect(thread.id) {
    if (!scrolledToEnd && thread.messages.isNotEmpty()) {
      listState.scrollToItem(firstMessageIndex + thread.messages.size - 1)
      scrolledToEnd = true
    }
  }

  LazyColumn(
    state = listState,
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(Spacing.lg),
    verticalArrangement = Arrangement.spacedBy(Spacing.md),
  ) {
    item {
      Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Text(thread.subject, style = MaterialTheme.typography.titleMedium)
        Text(
          listOfNotNull(
            feedbackTypeLabel(thread.type),
            feedbackStatusLabel(thread.status),
            stringResource(R.string.feedback_created_at, formatRelativeDate(thread.createdAt)),
          ).joinToString(" · "),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
    }
    thread.techInfo?.let { info ->
      item {
        Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
          Text(
            stringResource(R.string.feedback_tech_info_title),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          TechInfoLines(
            appVersion = info.appVersion,
            platform = info.platform?.let(::platformLabel),
            os = info.os,
            locale = info.locale,
          )
        }
      }
    }
    items(thread.messages, key = { it.id }) { message -> MessageBubble(message) }
    item { ReplyArea(viewModel, thread, online) }
    item {
      Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        viewModel.deleteError?.let {
          Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
        TextButton(
          onClick = onDelete,
          enabled = !viewModel.deleting && online,
          colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error),
        ) {
          Text(stringResource(R.string.feedback_delete))
        }
      }
    }
  }
}

@Composable
private fun MessageBubble(message: FeedbackMessage) {
  val mine = message.authorKind == "USER"
  Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
    // Odpověď správce je ta zpráva, kvůli které se uživatel vrací — `secondaryContainer` jako
    // jinde v appce pro zvýrazněnou, ne chybovou plochu. `primaryContainer` schéma appky
    // nepřepisuje (zůstává výchozí fialová Material 3), ke značkové modré by neseděl.
    Surface(
      color = if (mine) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.secondaryContainer,
      contentColor = if (mine) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSecondaryContainer,
      shape = MaterialTheme.shapes.medium,
      modifier = Modifier.fillMaxWidth(MESSAGE_WIDTH_FRACTION),
    ) {
      Column(Modifier.padding(Spacing.md), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
          Text(
            stringResource(if (mine) R.string.feedback_author_user else R.string.feedback_author_admin),
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.weight(1f),
          )
          Text(formatRelativeDate(message.createdAt), style = MaterialTheme.typography.labelSmall)
        }
        // Prostý text, nikdy HTML (docs/soukromi.md) — označit a zkopírovat ale jde.
        SelectionContainer {
          Text(message.body, style = MaterialTheme.typography.bodyMedium)
        }
      }
    }
  }
}

@Composable
private fun ReplyArea(viewModel: FeedbackThreadViewModel, thread: FeedbackThreadDetail, online: Boolean) {
  if (!thread.canReply) {
    Text(
      stringResource(
        // Uzavřené vlákno může říct proč; zablokovaná funkce jen neutrálně, bez důvodu (zadání).
        if (thread.status == "CLOSED") R.string.feedback_thread_closed else R.string.feedback_reply_unavailable,
      ),
      style = MaterialTheme.typography.bodyMedium,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    return
  }
  val maxLength = viewModel.settings.maxBodyLength
  val length = viewModel.reply.trim().length
  val tooLong = length > maxLength
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
    OutlinedTextField(
      value = viewModel.reply,
      onValueChange = { viewModel.reply = it },
      label = { Text(stringResource(R.string.feedback_reply_label)) },
      minLines = 3,
      isError = tooLong,
      supportingText = {
        Row(Modifier.fillMaxWidth()) {
          Text(if (tooLong) stringResource(R.string.feedback_too_long) else "", modifier = Modifier.weight(1f))
          Text(stringResource(R.string.feedback_length_counter, length, maxLength))
        }
      },
      modifier = Modifier.fillMaxWidth(),
    )
    viewModel.replyError?.let {
      Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }
    Button(
      onClick = { viewModel.sendReply() },
      enabled = viewModel.replyValid && !viewModel.sending && online,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Text(stringResource(if (viewModel.sending) R.string.feedback_sending else R.string.feedback_reply_send))
    }
  }
}

/** Server ukládá platformu jako `ClientKind` (`ANDROID`/`WEB`) — pro člověka čitelný tvar. */
private fun platformLabel(value: String): String = when (value) {
  "ANDROID" -> FEEDBACK_PLATFORM_ANDROID
  "WEB" -> "Web"
  else -> value
}
