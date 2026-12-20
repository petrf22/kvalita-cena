package cz.kvalitacena.ui.feedback

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.crash.CrashReporter
import cz.kvalitacena.network.FeedbackTechInfoInput
import cz.kvalitacena.ui.common.OfflineBanner
import cz.kvalitacena.ui.common.SingleLineTextField
import cz.kvalitacena.ui.navigation.ReportUnsavedChanges
import cz.kvalitacena.ui.theme.Spacing

/**
 * Nová zpráva zpětné vazby (docs/soukromi.md, „Zpětná vazba"). Uživatel přesně vidí, co se
 * s technickými údaji odešle; záznam o pádu se připojí jen po výslovném zaškrtnutí. Po
 * odeslání [onCreated] s id vlákna — obrazovka se nahradí jeho detailem.
 */
@Composable
fun FeedbackNewThreadScreen(onCreated: (String) -> Unit, onOpenAccount: () -> Unit) {
  val context = LocalContext.current
  val appContext = context.applicationContext
  val viewModel: FeedbackNewThreadViewModel = viewModel(
    factory = viewModelFactory {
      initializer {
        FeedbackNewThreadViewModel(
          AppContainer.graphQlClient,
          AppContainer.feedbackPrefs,
          // Načteno jednou se vznikem ViewModelu: nový pád by stejně ukončil proces.
          pendingCrashReport = CrashReporter.pendingReport(appContext),
          clearCrashReport = { CrashReporter.clearPendingReport(appContext) },
        )
      }
    },
  )
  val sessionKnown by AppContainer.authRepository.sessionKnown.collectAsState()
  val isLoggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()
  val online by AppContainer.networkMonitor.online.collectAsState()

  ReportUnsavedChanges(viewModel.hasUnsavedChanges)
  LaunchedEffect(viewModel.createdThreadId) { viewModel.createdThreadId?.let(onCreated) }

  when {
    !sessionKnown -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    !isLoggedIn -> FeedbackLoginRequired(
      githubUrl = viewModel.settings.githubIssuesUrl?.takeIf { it.isNotBlank() },
      onOpenAccount = onOpenAccount,
    )
    else -> Column(Modifier.fillMaxSize()) {
      if (!online) OfflineBanner(stringResource(R.string.feedback_offline_banner))
      FeedbackNewThreadForm(viewModel, online)
    }
  }
}

@Composable
private fun FeedbackNewThreadForm(viewModel: FeedbackNewThreadViewModel, online: Boolean) {
  val settings = viewModel.settings
  val techInfo = currentFeedbackTechInfo()
  val crashHeader = stringResource(R.string.feedback_crash_report_header)

  Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Spacing.lg),
    verticalArrangement = Arrangement.spacedBy(Spacing.md),
  ) {
    Text(stringResource(R.string.feedback_type_label), style = MaterialTheme.typography.titleSmall)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      FEEDBACK_THREAD_TYPES.forEach { value ->
        FilterChip(
          selected = viewModel.type == value,
          onClick = { viewModel.type = value },
          label = { Text(feedbackTypeLabel(value).orEmpty()) },
        )
      }
    }

    val subjectLength = normalizeFeedbackSubject(viewModel.subject).length
    val subjectTooShort = viewModel.subject.isNotBlank() && subjectLength < settings.minSubjectLength
    val subjectTooLong = subjectLength > settings.maxSubjectLength
    SingleLineTextField(
      value = viewModel.subject,
      onValueChange = { viewModel.subject = it },
      label = stringResource(R.string.feedback_subject_label),
      isError = subjectTooShort || subjectTooLong,
      supportingText = {
        Row(Modifier.fillMaxWidth()) {
          Text(
            stringResource(
              when {
                subjectTooShort -> R.string.feedback_subject_too_short
                subjectTooLong -> R.string.feedback_too_long
                else -> R.string.feedback_subject_hint
              },
            ),
            modifier = Modifier.weight(1f),
          )
          Text(stringResource(R.string.feedback_length_counter, subjectLength, settings.maxSubjectLength))
        }
      },
      modifier = Modifier.fillMaxWidth(),
    )

    val bodyLength = viewModel.body.trim().length
    val bodyTooLong = bodyLength > settings.maxBodyLength
    OutlinedTextField(
      value = viewModel.body,
      onValueChange = { viewModel.body = it },
      label = { Text(stringResource(R.string.feedback_body_label)) },
      placeholder = { Text(stringResource(R.string.feedback_body_placeholder)) },
      minLines = 6,
      isError = bodyTooLong,
      supportingText = {
        Row(Modifier.fillMaxWidth()) {
          Text(if (bodyTooLong) stringResource(R.string.feedback_too_long) else "", modifier = Modifier.weight(1f))
          Text(stringResource(R.string.feedback_length_counter, bodyLength, settings.maxBodyLength))
        }
      },
      modifier = Modifier.fillMaxWidth(),
    )

    HorizontalDivider()

    CheckboxRow(
      checked = viewModel.attachTechInfo,
      onCheckedChange = { viewModel.attachTechInfo = it },
      label = stringResource(R.string.feedback_tech_info_attach),
    )
    TechInfoPreview(if (viewModel.attachTechInfo) techInfo else null)

    if (viewModel.pendingCrashReport != null) {
      HorizontalDivider()
      // Výchozí nezaškrtnuto (docs/soukromi.md) — záznam o pádu nikdy neodejde bez výslovné akce.
      CheckboxRow(
        checked = viewModel.attachCrashReport,
        onCheckedChange = { viewModel.attachCrashReport = it },
        label = stringResource(R.string.feedback_attach_crash_report),
      )
      Text(
        stringResource(R.string.feedback_crash_report_note),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      if (viewModel.crashReportDoesNotFit(crashHeader)) {
        Text(
          stringResource(R.string.feedback_crash_report_no_room),
          color = MaterialTheme.colorScheme.error,
          style = MaterialTheme.typography.bodySmall,
        )
      } else if (viewModel.attachCrashReport) {
        CrashReportPreview(viewModel.bodyToSend(crashHeader).removePrefix(viewModel.body.trim()))
      }
    }

    viewModel.submitError?.let {
      Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }

    Button(
      onClick = { viewModel.submit(techInfo, crashHeader) },
      enabled = viewModel.canSubmit && online,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Text(stringResource(if (viewModel.submitting) R.string.feedback_sending else R.string.feedback_send))
    }
  }
}

/** Celý řádek je klepací cíl (ne jen 20dp čtvereček) — a čtečka obrazovky ho čte jako jedno zaškrtávátko. */
@Composable
private fun CheckboxRow(checked: Boolean, onCheckedChange: (Boolean) -> Unit, label: String) {
  Row(
    Modifier.fillMaxWidth().toggleable(value = checked, role = Role.Checkbox, onValueChange = onCheckedChange),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Checkbox(checked = checked, onCheckedChange = null)
    Text(label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(start = Spacing.sm))
  }
}

/**
 * Přesný výčet toho, co se s technickými údaji uloží — čtyři hodnoty a nic dalšího
 * (docs/soukromi.md). Platformu doplní server, uživatel ji tu ale vidí taky.
 */
@Composable
private fun TechInfoPreview(techInfo: FeedbackTechInfoInput?) {
  val muted = MaterialTheme.colorScheme.onSurfaceVariant
  val style = MaterialTheme.typography.bodySmall
  if (techInfo == null) {
    Text(stringResource(R.string.feedback_tech_info_none), style = style, color = muted)
    return
  }
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Text(stringResource(R.string.feedback_tech_info_preview_title), style = style, color = muted)
    TechInfoLines(
      appVersion = techInfo.appVersion,
      platform = FEEDBACK_PLATFORM_ANDROID,
      os = techInfo.os,
      locale = techInfo.locale,
    )
  }
}

/** Řádky technických údajů — v náhledu před odesláním i v detailu vlákna (co se doopravdy uložilo). */
@Composable
fun TechInfoLines(appVersion: String?, platform: String?, os: String?, locale: String?) {
  val muted = MaterialTheme.colorScheme.onSurfaceVariant
  val style = MaterialTheme.typography.bodySmall
  appVersion?.let { Text(stringResource(R.string.feedback_tech_info_app_version, it), style = style, color = muted) }
  platform?.let { Text(stringResource(R.string.feedback_tech_info_platform, it), style = style, color = muted) }
  os?.let { Text(stringResource(R.string.feedback_tech_info_os, it), style = style, color = muted) }
  locale?.let { Text(stringResource(R.string.feedback_tech_info_locale, it), style = style, color = muted) }
}

@Composable
private fun CrashReportPreview(appended: String) {
  var expanded by rememberSaveable { mutableStateOf(false) }
  TextButton(onClick = { expanded = !expanded }) {
    Text(stringResource(if (expanded) R.string.feedback_crash_report_hide else R.string.feedback_crash_report_show))
  }
  if (expanded) {
    val text = remember(appended) { appended.trim() }
    Text(
      text,
      style = MaterialTheme.typography.bodySmall,
      fontFamily = FontFamily.Monospace,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
  }
}
