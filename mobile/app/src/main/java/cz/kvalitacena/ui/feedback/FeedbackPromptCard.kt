package cz.kvalitacena.ui.feedback

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.ui.theme.Spacing

private const val THUMB_UP = "\uD83D\uDC4D"
private const val THUMB_DOWN = "\uD83D\uDC4E"

/**
 * Malá karta s nenápadnou výzvou ke zpětné vazbě (ne dialog — nikdy neblokuje práci). Bez
 * signálu se nová výzva neukazuje, rozepsané hodnocení ale nezmizí. [onWriteFeedback] otevře
 * zpětnou vazbu; výzva se tím považuje za vyřízenou.
 */
@Composable
fun FeedbackPromptCard(onWriteFeedback: () -> Unit, modifier: Modifier = Modifier) {
  val viewModel: FeedbackPromptViewModel = viewModel(
    factory = viewModelFactory {
      initializer { FeedbackPromptViewModel(AppContainer.graphQlClient, AppContainer.feedbackPrefs) }
    },
  )
  val online by AppContainer.networkMonitor.online.collectAsState()
  LaunchedEffect(Unit) { viewModel.evaluate() }

  val step = viewModel.step
  if (step == FeedbackPromptViewModel.Step.HIDDEN) return
  if (step == FeedbackPromptViewModel.Step.ASK && !online) return

  OutlinedCard(modifier = modifier.fillMaxWidth()) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
      when (step) {
        FeedbackPromptViewModel.Step.ASK -> AskContent(
          onUp = { viewModel.choose(FEEDBACK_RATING_UP) },
          onDown = { viewModel.choose(FEEDBACK_RATING_DOWN) },
          onWrite = {
            viewModel.writeFeedback()
            onWriteFeedback()
          },
          onLater = viewModel::later,
        )
        FeedbackPromptViewModel.Step.COMMENT -> CommentContent(viewModel, online)
        FeedbackPromptViewModel.Step.THANKS -> {
          Text(stringResource(R.string.feedback_prompt_thanks), style = MaterialTheme.typography.bodyMedium)
          TextButton(onClick = viewModel::closeThanks, modifier = Modifier.align(Alignment.End)) {
            Text(stringResource(R.string.common_close))
          }
        }
        FeedbackPromptViewModel.Step.HIDDEN -> Unit
      }
    }
  }
}

@Composable
private fun AskContent(onUp: () -> Unit, onDown: () -> Unit, onWrite: () -> Unit, onLater: () -> Unit) {
  Text(stringResource(R.string.feedback_prompt_text), style = MaterialTheme.typography.bodyMedium)
  val upDescription = stringResource(R.string.feedback_prompt_up)
  val downDescription = stringResource(R.string.feedback_prompt_down)
  FlowRow(
    horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
    verticalArrangement = Arrangement.spacedBy(Spacing.xs),
  ) {
    OutlinedButton(onClick = onUp, modifier = Modifier.semantics { contentDescription = upDescription }) {
      Text(THUMB_UP)
    }
    OutlinedButton(onClick = onDown, modifier = Modifier.semantics { contentDescription = downDescription }) {
      Text(THUMB_DOWN)
    }
    TextButton(onClick = onWrite) { Text(stringResource(R.string.feedback_prompt_write)) }
    TextButton(onClick = onLater) { Text(stringResource(R.string.feedback_prompt_later)) }
  }
}

@Composable
private fun CommentContent(viewModel: FeedbackPromptViewModel, online: Boolean) {
  val up = viewModel.rating == FEEDBACK_RATING_UP
  Text(
    "${if (up) THUMB_UP else THUMB_DOWN}  " +
      stringResource(if (up) R.string.feedback_prompt_comment_intro_up else R.string.feedback_prompt_comment_intro_down),
    style = MaterialTheme.typography.bodyMedium,
  )
  val max = viewModel.maxCommentLength
  val length = viewModel.comment.trim().length
  OutlinedTextField(
    value = viewModel.comment,
    onValueChange = { viewModel.comment = it },
    label = { Text(stringResource(R.string.feedback_prompt_comment_label)) },
    minLines = 2,
    isError = !viewModel.commentValid,
    supportingText = { Text(stringResource(R.string.feedback_length_counter, length, max)) },
    modifier = Modifier.fillMaxWidth(),
  )
  viewModel.error?.let {
    Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
  }
  Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalAlignment = Alignment.CenterVertically) {
    Button(onClick = viewModel::send, enabled = viewModel.commentValid && !viewModel.sending && online) {
      Text(stringResource(if (viewModel.sending) R.string.feedback_sending else R.string.feedback_send))
    }
    TextButton(onClick = viewModel::backToAsk, enabled = !viewModel.sending) {
      Text(stringResource(R.string.common_back))
    }
  }
}
